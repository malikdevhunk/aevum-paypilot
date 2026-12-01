// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {TestUSD8} from "./TestUSD8.sol";
import {PayPilot} from "../PayPilot.sol";

/// @notice Test token that tries to reenter PayPilot during a transfer.
contract ReentrantUSD8 is TestUSD8 {
    enum Attack {
        None,
        Approve,
        Release,
        Withdraw,
        Refund,
        Deposit
    }

    PayPilot public pilot;
    uint256 public requestId;
    uint256 public amount;
    Attack public attack;

    function setAttack(PayPilot pilot_, uint256 requestId_, uint256 amount_, Attack attack_) external {
        pilot = pilot_;
        requestId = requestId_;
        amount = amount_;
        attack = attack_;
    }

    function transfer(address to, uint256 value) public override returns (bool) {
        _move(msg.sender, to, value);
        _reenter();
        return true;
    }

    function transferFrom(address from, address to, uint256 value) public override returns (bool) {
        uint256 allowed = allowance[from][msg.sender];
        if (allowed != type(uint256).max) {
            require(allowed >= value, "allowance");
            allowance[from][msg.sender] = allowed - value;
        }
        _move(from, to, value);
        _reenter();
        return true;
    }

    function _reenter() internal {
        if (address(pilot) == address(0) || attack == Attack.None) return;
        Attack current = attack;
        attack = Attack.None;
        if (current == Attack.Approve) {
            pilot.approve(requestId);
        } else if (current == Attack.Release) {
            pilot.release(requestId);
        } else if (current == Attack.Withdraw) {
            pilot.withdraw(amount);
        } else if (current == Attack.Refund) {
            pilot.refund(requestId);
        } else if (current == Attack.Deposit) {
            allowance[address(this)][address(pilot)] = amount;
            pilot.deposit(amount);
        }
    }
}
