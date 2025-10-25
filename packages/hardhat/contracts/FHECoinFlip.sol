// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {SepoliaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * @title FHECoinFlip
 * @dev Users can submit encrypted coin flip results (win=1, lose=0). 
 *      Only the user and contract can decrypt. History is stored per user.
 */
contract FHECoinFlip is SepoliaConfig {
    // Encrypted result history per user
    mapping(address => euint32[]) private _userHistory;

    /**
     * @notice Submit a coin flip result
     * @param resultEncrypted The encrypted result (1: win, 0: lose)
     * @param proof Zero-knowledge proof for encrypted input
     */
    function submitResult(externalEuint32 resultEncrypted, bytes calldata proof) external {
        // Decrypt externally submitted result
        euint32 result = FHE.fromExternal(resultEncrypted, proof);

        // Store in history
        _userHistory[msg.sender].push(result);

        // Allow the user and contract to decrypt
        FHE.allow(result, msg.sender);
        FHE.allowThis(result);
    }

    /**
     * @notice Get the history of encrypted results for a user
     * @param user The address whose history to fetch
     * @return Array of encrypted results
     */
    function getHistory(address user) external view returns (euint32[] memory) {
        return _userHistory[user];
    }

    /**
     * @notice Get the latest encrypted result for a user
     * @param user The address whose latest result to fetch
     * @return Latest encrypted result
     */
    function getLatestResult(address user) external view returns (euint32) {
        require(_userHistory[user].length > 0, "No history found");
        return _userHistory[user][_userHistory[user].length - 1];
    }

    /**
     * @notice Get the total number of flips submitted by a user
     * @param user The address to query
     */
    function getFlipCount(address user) external view returns (uint256) {
        return _userHistory[user].length;
    }
}
