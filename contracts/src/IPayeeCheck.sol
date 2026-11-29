// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice Payee confirmation seam used by PayPilot.
/// @dev The shipped implementation is PayeeDirectory, a local name-to-address
///      record. QDay's ERC-8004 registry is still in internal testing and is
///      not open for this challenge, so this interface is not a claim that
///      ERC-8004 is live. A later PayPilot deployment can point at an adapter
///      that reads a published ERC-8004 identity registry. PayPilot stores the
///      check as an immutable, so a live deployment cannot be switched silently.
interface IPayeeCheck {
    /// @return ok True when `payee` currently stands behind `nameHash`.
    function confirm(address payee, bytes32 nameHash) external view returns (bool);
}
