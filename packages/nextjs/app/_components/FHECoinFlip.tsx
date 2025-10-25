"use client";

import { useMemo, useState } from "react";
import { useFhevm } from "@fhevm-sdk";
import { AnimatePresence, motion } from "framer-motion";
import { useAccount } from "wagmi";
import { RainbowKitCustomConnectButton } from "~~/components/helper/RainbowKitCustomConnectButton";
import { useFHECoinFlipWagmi } from "~~/hooks/useFHECoinFlipWagmi";

export const FHECoinFlip = () => {
  const { isConnected, chain } = useAccount();
  const chainId = chain?.id;

  const provider = useMemo(() => (typeof window !== "undefined" ? (window as any).ethereum : undefined), []);

  const initialMockChains = {
    11155111: `https://eth-sepolia.g.alchemy.com/v2/${process.env.NEXT_PUBLIC_ALCHEMY_API_KEY}`,
  };

  const {
    instance: fhevmInstance,
    status: fhevmStatus,
    error: fhevmError,
  } = useFhevm({
    provider,
    chainId,
    initialMockChains,
    enabled: true,
  });

  const fheDice = useFHECoinFlipWagmi({ instance: fhevmInstance, initialMockChains });

  const [selectedNumber, setSelectedNumber] = useState<number | null>(null);
  const [diceNumber, setDiceNumber] = useState<number | null>(null);
  const [isRolling, setIsRolling] = useState(false);
  const [lastResult, setLastResult] = useState<{ win: boolean; player: number; dice: number } | null>(null);

  if (!isConnected) {
    return (
      <div className="flex min-h-[80vh] w-full items-center justify-center bg-gradient-to-br from-gray-900 to-black text-white">
        <motion.div
          className="backdrop-blur-lg bg-white/10 border border-white/20 rounded-3xl p-12 text-center shadow-2xl"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
        >
          <div className="text-6xl mb-4 animate-bounce">🎲</div>
          <h2 className="text-4xl font-extrabold mb-3">Connect Your Wallet</h2>
          <p className="text-gray-300 mb-6">Play the FHE Coin Flip securely.</p>
          <RainbowKitCustomConnectButton />
        </motion.div>
      </div>
    );
  }

  const handleDiceRoll = async (num: number) => {
    if (!fheDice.canSubmit || fheDice.isProcessing || isRolling) return;

    setSelectedNumber(num);
    setIsRolling(true);
    setDiceNumber(null);

    const rolled = Math.floor(Math.random() * 6) + 1;
    setDiceNumber(rolled);
    const win = rolled === num;

    await fheDice.submitResult(win ? 1 : 0);
    await fheDice.refreshHistory();

    setLastResult({ win, player: num, dice: rolled });
    setIsRolling(false);
  };

  const handleDecrypt = async () => {
    if (!fheDice.canDecrypt || fheDice.isDecrypting) return;
    try {
      await fheDice.decryptResult();
    } catch {}
  };

  return (
    <div className="h-[calc(100vh-52px)] w-full text-gray-100 py-12 px-6">
      <motion.div
        className="max-w-6xl mx-auto grid grid-cols-12 gap-8"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
      >
        {/* LEFT PANEL */}
        <div className="col-span-8 flex flex-col gap-6">
          <motion.div
            className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-8 shadow-2xl hover:shadow-yellow-400/20 transition"
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
          >
            <h1 className="text-3xl font-extrabold mb-4 text-yellow-400 flex items-center gap-2">🎲 FHE Coin Flip</h1>
            <p className="text-gray-300 mb-6">Pick a number 1–6, roll the dice, and see if you win!</p>

            {/* Dice Buttons */}
            <div className="grid grid-cols-6 gap-4 mb-6">
              {[1, 2, 3, 4, 5, 6].map(n => (
                <GameButton
                  key={n}
                  label={n.toString()}
                  onClick={() => handleDiceRoll(n)}
                  disabled={isRolling || fheDice.isProcessing || !fheDice.canSubmit}
                />
              ))}
            </div>

            {/* Dice Animation */}
            {selectedNumber !== null && (
              <div className="flex justify-center items-center h-24 mb-4">
                <AnimatePresence>
                  {isRolling ? (
                    <motion.div
                      key="rolling"
                      className="text-7xl animate-spin"
                      initial={{ scale: 0.8 }}
                      animate={{ scale: 1 }}
                      exit={{ scale: 0 }}
                    >
                      🎲
                    </motion.div>
                  ) : diceNumber !== null ? (
                    <motion.div key="dice" initial={{ scale: 0 }} animate={{ scale: 1 }} className="text-7xl">
                      {["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"][diceNumber]}
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            )}

            {/* Last Result */}
            {lastResult && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="mt-4 bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-4 shadow-inner text-yellow-300"
              >
                <h3 className="font-bold mb-2">💬 Last Result</h3>
                <p>
                  You picked: {lastResult.player}, Dice: {lastResult.dice} → {lastResult.win ? "✅ Win!" : "❌ Lose!"}
                </p>
              </motion.div>
            )}

            {/* Message */}
            {fheDice.message && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="mt-4 bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-4 shadow-inner text-yellow-300"
              >
                <h3 className="font-bold mb-2">💬 Message</h3>
                <p>{fheDice.message}</p>
              </motion.div>
            )}
          </motion.div>

          {/* FHEVM Status */}
          <motion.div
            className="bg-white/5 backdrop-blur-2xl border border-white/10 rounded-3xl p-6 shadow-lg"
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
          >
            <h3 className="text-xl font-semibold mb-4 text-yellow-300 border-b border-yellow-700 pb-2">
              ⚙️ FHEVM Status
            </h3>
            <StatusRow label="Instance" value={fhevmInstance ? "✅ Connected" : "❌ None"} />
            <StatusRow label="Chain ID" value={chainId ?? "Unknown"} />
            <StatusRow label="Status" value={fhevmStatus || "—"} />
            <StatusRow label="Error" value={fhevmError ?? "No errors"} />
          </motion.div>
        </div>

        {/* RIGHT PANEL - Flip History */}
        <div className="col-span-4 flex flex-col">
          <motion.div
            className="bg-white/5 backdrop-blur-2xl border border-white/10 rounded-3xl p-6 flex-1 flex flex-col justify-between shadow-lg"
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
          >
            <div>
              <h3 className="text-xl font-semibold mb-4 text-yellow-300 border-b border-yellow-700 pb-2">🧾 History</h3>

              {fheDice.history && fheDice.history.length > 0 ? (
                <div className="max-h-100 overflow-y-auto mb-4 space-y-2">
                  {fheDice.history.length > 0 ? (
                    fheDice.history.map((flip, idx) => {
                      const decrypted = Number(fheDice.results?.[flip]);
                      console.log(Number.isNaN(decrypted))
                      return (
                        <div
                          key={idx}
                          className="flex justify-between items-center font-mono text-yellow-400 px-2 py-1 bg-white/5 rounded-lg"
                        >
                          <span>{idx + 1}.</span>
                          <span>
                            {Number.isNaN(decrypted) ?  "🔒 Encrypted" : (decrypted === 1 ? "✅ Win" : "❌ Lose")}
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="text-gray-400 italic">No flips yet — try your luck!</div>
                  )}
                </div>
              ) : (
                <p className="text-gray-400 italic">No flips yet — try your luck!</p>
              )}
            </div>

            <button
              onClick={handleDecrypt}
              disabled={!fheDice.canDecrypt || fheDice.isDecrypting || fheDice.history?.length === 0}
              className={`w-full px-4 py-3 rounded-lg bg-yellow-500 text-black font-semibold hover:bg-yellow-400 transition ${
                fheDice.isDecrypting || fheDice.history?.length === 0 ? "opacity-60 cursor-not-allowed" : ""
              }`}
            >
              🔓 {fheDice.isDecrypting ? "Decrypting..." : "Decrypt"}
            </button>
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
};

/* --- Components --- */
function GameButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled: boolean }) {
  return (
    <button
      className={`relative overflow-hidden py-3 rounded-xl font-semibold text-lg shadow-md transition ${
        disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer"
      } bg-gradient-to-br from-gray-800 to-gray-900 text-yellow-300 border border-yellow-400/30 hover:from-yellow-700 hover:to-yellow-600 hover:text-black`}
      onClick={onClick}
      disabled={disabled}
    >
      <motion.span whileTap={{ scale: 0.95 }}>{label}</motion.span>
    </button>
  );
}

function StatusRow({ label, value }: { label: string; value: any }) {
  return (
    <div className="flex justify-between items-center bg-white/10 border border-white/20 rounded-xl px-4 py-2 mb-2">
      <span className="text-gray-300">{label}</span>
      <span className="font-mono text-sm text-yellow-400">{String(value)}</span>
    </div>
  );
}
