"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useDeployedContractInfo } from "./helper";
import { useWagmiEthers } from "./wagmi/useWagmiEthers";
import { FhevmInstance } from "@fhevm-sdk";
import {
  buildParamsFromAbi,
  getEncryptionMethod,
  useFHEDecrypt,
  useFHEEncryption,
  useInMemoryStorage,
} from "@fhevm-sdk";
import { ethers } from "ethers";
import { useReadContract } from "wagmi";
import type { Contract } from "~~/utils/helper/contract";
import type { AllowedChainIds } from "~~/utils/helper/networks";

export const useFHECoinFlipWagmi = (parameters: {
  instance: FhevmInstance | undefined;
  initialMockChains?: Readonly<Record<number, string>>;
}) => {
  const { instance, initialMockChains } = parameters;
  const { storage: fhevmDecryptionSignatureStorage } = useInMemoryStorage();
  const { chainId, accounts, isConnected, ethersReadonlyProvider, ethersSigner } = useWagmiEthers(initialMockChains);

  const allowedChainId = typeof chainId === "number" ? (chainId as AllowedChainIds) : undefined;
  const { data: fheCoinFlip } = useDeployedContractInfo({
    contractName: "FHECoinFlip",
    chainId: allowedChainId,
  });

  type FHECoinFlipInfo = Contract<"FHECoinFlip"> & { chainId?: number };

  const [message, setMessage] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  const hasContract = Boolean(fheCoinFlip?.address && fheCoinFlip?.abi);
  const hasSigner = Boolean(ethersSigner);
  const hasProvider = Boolean(ethersReadonlyProvider);

  const getContract = (mode: "read" | "write") => {
    if (!hasContract) return undefined;
    const providerOrSigner = mode === "read" ? ethersReadonlyProvider : ethersSigner;
    if (!providerOrSigner) return undefined;
    return new ethers.Contract(fheCoinFlip!.address, (fheCoinFlip as FHECoinFlipInfo).abi, providerOrSigner);
  };

  // Lấy lịch sử của user
  const { data: historyData, refetch: refreshHistory } = useReadContract({
    address: hasContract ? (fheCoinFlip!.address as `0x${string}`) : undefined,
    abi: hasContract ? ((fheCoinFlip as FHECoinFlipInfo).abi as any) : undefined,
    functionName: "getHistory" as const,
    args: [accounts ? accounts[0] : ""],
    query: {
      enabled: Boolean(hasContract && hasProvider),
      refetchOnWindowFocus: false,
    },
  });

  // Tạo request cho tất cả flips
  const requests = useMemo(() => {
    if (!historyData || !Array.isArray(historyData)) return undefined;
    return historyData.map(item => ({ handle: item, contractAddress: fheCoinFlip!.address }));
  }, [historyData, fheCoinFlip?.address]);

  const {
    canDecrypt,
    decrypt,
    isDecrypting,
    message: decMsg,
    results,
  } = useFHEDecrypt({
    instance,
    ethersSigner: ethersSigner as any,
    fhevmDecryptionSignatureStorage,
    chainId,
    requests,
  });

  useEffect(() => {
    if (decMsg) setMessage(decMsg);
  }, [decMsg]);

  const decryptResult = decrypt; // decrypt 1 flip hoặc tất cả flips

  // FHE encrypt
  const { encryptWith } = useFHEEncryption({
    instance,
    ethersSigner: ethersSigner as any,
    contractAddress: fheCoinFlip?.address,
  });

  const canSubmit = useMemo(
    () => Boolean(hasContract && instance && hasSigner && !isProcessing),
    [hasContract, instance, hasSigner, isProcessing],
  );

  const getEncryptionMethodFor = (functionName: "submitResult") => {
    const functionAbi = fheCoinFlip?.abi.find(item => item.type === "function" && item.name === functionName);
    if (!functionAbi) {
      return { method: undefined as string | undefined, error: `Function ABI not found for ${functionName}` };
    }
    if (!functionAbi.inputs || functionAbi.inputs.length === 0) {
      return { method: undefined as string | undefined, error: `No inputs found for ${functionName}` };
    }
    const firstInput = functionAbi.inputs[0]!;
    return { method: getEncryptionMethod(firstInput.internalType), error: undefined };
  };

  const submitResult = useCallback(
    async (winOrLose: number) => {
      if (isProcessing || !canSubmit) return;
      setIsProcessing(true);
      setMessage(`Submitting result (${winOrLose})...`);
      try {
        const { method, error } = getEncryptionMethodFor("submitResult");
        if (!method) return setMessage(error ?? "Encryption method not found");
        setMessage(`Encrypting with ${method}...`);
        const enc = await encryptWith(builder => {
          (builder as any)[method](winOrLose);
        });
        if (!enc) return setMessage("Encryption failed");
        const writeContract = getContract("write");
        if (!writeContract) return setMessage("Contract info or signer not available");
        const params = buildParamsFromAbi(enc, [...fheCoinFlip!.abi] as any[], "submitResult");
        const tx = await writeContract.submitResult(...params, { gasLimit: 300_000 });
        setMessage("Waiting for transaction...");
        await tx.wait();
        setMessage(`Result (${winOrLose}) submitted!`);
        await refreshHistory();
      } catch (e) {
        setMessage(`submitResult() failed: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        setIsProcessing(false);
      }
    },
    [isProcessing, canSubmit, encryptWith, getContract, refreshHistory, fheCoinFlip?.abi],
  );

  useEffect(() => {
    setMessage("");
  }, [accounts, chainId]);

  return {
    contractAddress: fheCoinFlip?.address,
    canDecrypt,
    decryptResult,
    submitResult,
    refreshHistory,
    history: historyData,
    results,
    isDecrypting,
    isProcessing,
    canSubmit,
    chainId,
    accounts,
    isConnected,
    ethersSigner,
    message,
  };
};
