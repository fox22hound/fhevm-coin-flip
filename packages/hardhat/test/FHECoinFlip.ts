import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, fhevm } from "hardhat";
import { FHECoinFlip, FHECoinFlip__factory } from "../types";
import { expect } from "chai";
import { FhevmType } from "@fhevm/hardhat-plugin";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture() {
  const factory = (await ethers.getContractFactory("FHECoinFlip")) as FHECoinFlip__factory;
  const coinFlipContract = (await factory.deploy()) as FHECoinFlip;
  const coinFlipContractAddress = await coinFlipContract.getAddress();

  return { coinFlipContract, coinFlipContractAddress };
}

describe("FHECoinFlip", function () {
  let signers: Signers;
  let coinFlipContract: FHECoinFlip;
  let coinFlipContractAddress: string;

  before(async function () {
    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { deployer: ethSigners[0], alice: ethSigners[1], bob: ethSigners[2] };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn("This hardhat test suite cannot run on Sepolia Testnet");
      this.skip();
    }

    ({ coinFlipContract, coinFlipContractAddress } = await deployFixture());
  });

  it("should start with empty history for a new user", async function () {
    const history = await coinFlipContract.getHistory(signers.alice.address);
    expect(history.length).to.eq(0);
  });

  it("should submit a coin flip result and store it in history", async function () {
    // Encrypt 1 (win) for Alice
    const encryptedWin = await fhevm
      .createEncryptedInput(coinFlipContractAddress, signers.alice.address)
      .add32(1)
      .encrypt();

    // Submit the result
    const tx = await coinFlipContract
      .connect(signers.alice)
      .submitResult(encryptedWin.handles[0], encryptedWin.inputProof);
    await tx.wait();

    // Fetch history and decrypt
    const encryptedHistory = await coinFlipContract.getHistory(signers.alice.address);
    expect(encryptedHistory.length).to.eq(1);

    const clearHistory = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      encryptedHistory[0],
      coinFlipContractAddress,
      signers.alice,
    );
    expect(clearHistory).to.eq(1);
  });

  it("should correctly return the latest result", async function () {
    // Submit 0 (lose) first
    const encryptedLose = await fhevm
      .createEncryptedInput(coinFlipContractAddress, signers.alice.address)
      .add32(0)
      .encrypt();
    let tx = await coinFlipContract
      .connect(signers.alice)
      .submitResult(encryptedLose.handles[0], encryptedLose.inputProof);
    await tx.wait();

    // Submit 1 (win) second
    const encryptedWin = await fhevm
      .createEncryptedInput(coinFlipContractAddress, signers.alice.address)
      .add32(1)
      .encrypt();
    tx = await coinFlipContract.connect(signers.alice).submitResult(encryptedWin.handles[0], encryptedWin.inputProof);
    await tx.wait();

    // Get latest result
    const latestEncrypted = await coinFlipContract.getLatestResult(signers.alice.address);
    const latestClear = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      latestEncrypted,
      coinFlipContractAddress,
      signers.alice,
    );
    expect(latestClear).to.eq(1);
  });

  it("should return correct flip count per user", async function () {
    // Initially zero flips
    let count = await coinFlipContract.getFlipCount(signers.alice.address);
    expect(count).to.eq(0);

    // Submit two flips
    for (const value of [0, 1]) {
      const encrypted = await fhevm
        .createEncryptedInput(coinFlipContractAddress, signers.alice.address)
        .add32(value)
        .encrypt();
      const tx = await coinFlipContract.connect(signers.alice).submitResult(encrypted.handles[0], encrypted.inputProof);
      await tx.wait();
    }

    count = await coinFlipContract.getFlipCount(signers.alice.address);
    expect(count).to.eq(2);
  });

  it("should allow multiple users to submit independently", async function () {
    const aliceEncrypted = await fhevm
      .createEncryptedInput(coinFlipContractAddress, signers.alice.address)
      .add32(1)
      .encrypt();

    const bobEncrypted = await fhevm
      .createEncryptedInput(coinFlipContractAddress, signers.bob.address)
      .add32(0)
      .encrypt();

    await coinFlipContract.connect(signers.alice).submitResult(aliceEncrypted.handles[0], aliceEncrypted.inputProof);
    await coinFlipContract.connect(signers.bob).submitResult(bobEncrypted.handles[0], bobEncrypted.inputProof);

    const aliceLatest = await coinFlipContract.getLatestResult(signers.alice.address);
    const bobLatest = await coinFlipContract.getLatestResult(signers.bob.address);

    const aliceClear = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      aliceLatest,
      coinFlipContractAddress,
      signers.alice,
    );
    const bobClear = await fhevm.userDecryptEuint(FhevmType.euint32, bobLatest, coinFlipContractAddress, signers.bob);

    expect(aliceClear).to.eq(1);
    expect(bobClear).to.eq(0);

    const aliceCount = await coinFlipContract.getFlipCount(signers.alice.address);
    const bobCount = await coinFlipContract.getFlipCount(signers.bob.address);

    expect(aliceCount).to.eq(1);
    expect(bobCount).to.eq(1);
  });

  it("should maintain correct history order", async function () {
    const flips = [1, 0, 1]; // win, lose, win
    for (const value of flips) {
      const encrypted = await fhevm
        .createEncryptedInput(coinFlipContractAddress, signers.alice.address)
        .add32(value)
        .encrypt();
      const tx = await coinFlipContract.connect(signers.alice).submitResult(encrypted.handles[0], encrypted.inputProof);
      await tx.wait();
    }

    const history = await coinFlipContract.getHistory(signers.alice.address);
    expect(history.length).to.eq(flips.length);

    for (let i = 0; i < flips.length; i++) {
      const clearValue = await fhevm.userDecryptEuint(
        FhevmType.euint32,
        history[i],
        coinFlipContractAddress,
        signers.alice,
      );
      expect(clearValue).to.eq(flips[i]);
    }
  });

  it("should allow multiple submissions from same user and update latest result", async function () {
    const encrypted1 = await fhevm
      .createEncryptedInput(coinFlipContractAddress, signers.alice.address)
      .add32(0)
      .encrypt();
    await coinFlipContract.connect(signers.alice).submitResult(encrypted1.handles[0], encrypted1.inputProof);

    const encrypted2 = await fhevm
      .createEncryptedInput(coinFlipContractAddress, signers.alice.address)
      .add32(1)
      .encrypt();
    await coinFlipContract.connect(signers.alice).submitResult(encrypted2.handles[0], encrypted2.inputProof);

    const latest = await coinFlipContract.getLatestResult(signers.alice.address);
    const latestClear = await fhevm.userDecryptEuint(FhevmType.euint32, latest, coinFlipContractAddress, signers.alice);
    expect(latestClear).to.eq(1);
  });

  it("should handle multiple users submitting multiple flips independently", async function () {
    const aliceFlips = [1, 1];
    const bobFlips = [0, 1];

    for (const value of aliceFlips) {
      const encrypted = await fhevm
        .createEncryptedInput(coinFlipContractAddress, signers.alice.address)
        .add32(value)
        .encrypt();
      await coinFlipContract.connect(signers.alice).submitResult(encrypted.handles[0], encrypted.inputProof);
    }

    for (const value of bobFlips) {
      const encrypted = await fhevm
        .createEncryptedInput(coinFlipContractAddress, signers.bob.address)
        .add32(value)
        .encrypt();
      await coinFlipContract.connect(signers.bob).submitResult(encrypted.handles[0], encrypted.inputProof);
    }

    const aliceCount = await coinFlipContract.getFlipCount(signers.alice.address);
    const bobCount = await coinFlipContract.getFlipCount(signers.bob.address);
    expect(aliceCount).to.eq(aliceFlips.length);
    expect(bobCount).to.eq(bobFlips.length);

    const aliceLatest = await coinFlipContract.getLatestResult(signers.alice.address);
    const bobLatest = await coinFlipContract.getLatestResult(signers.bob.address);
    const aliceLatestClear = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      aliceLatest,
      coinFlipContractAddress,
      signers.alice,
    );
    const bobLatestClear = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      bobLatest,
      coinFlipContractAddress,
      signers.bob,
    );

    expect(aliceLatestClear).to.eq(aliceFlips[aliceFlips.length - 1]);
    expect(bobLatestClear).to.eq(bobFlips[bobFlips.length - 1]);
  });

  it("should revert getLatestResult if user has no history", async function () {
    await expect(coinFlipContract.getLatestResult(signers.bob.address)).to.be.revertedWith("No history found");
  });
});
