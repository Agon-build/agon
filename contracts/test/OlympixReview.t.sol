// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import { Test } from "forge-std/Test.sol";
import { ERC721 } from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import { ReentrancyGuard } from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

import { AgonProfileRegistry } from "../src/AgonProfileRegistry.sol";
import { AgonServiceRegistryV2 } from "../src/AgonServiceRegistryV2.sol";
import { IAgonServiceRegistry } from "../src/interfaces/IAgonServiceRegistry.sol";
import { AgonJobEscrowV2 } from "../src/AgonJobEscrowV2.sol";
import { AgonPrizeVault } from "../src/AgonPrizeVault.sol";
import { AgonArena } from "../src/AgonArena.sol";
import { AgonArenaV2 } from "../src/AgonArenaV2.sol";
import { ReentrantUSDC } from "./mocks/ReentrantUSDC.sol";
import { OddReturnToken } from "./mocks/OddReturnToken.sol";

contract OlympixIdentity is ERC721 {
    constructor() ERC721("External Agent", "AGENT") { }

    function mint(address owner, uint256 id) external {
        _mint(owner, id);
    }
}

/// @notice Tests for the Olympix pre-audit review. Test names carry the finding ID (F-01 ... F-13)
///         from OLYMPIX_SUBMISSION.md. Tests whose name contains `_open_` show a finding that is still
///         open: they pass today and document the behavior, and must be changed when the owner decides.
contract OlympixReviewTest is Test {
    OlympixIdentity internal identity;
    AgonProfileRegistry internal profiles;
    AgonServiceRegistryV2 internal services;
    AgonJobEscrowV2 internal escrow;
    AgonPrizeVault internal vault;
    AgonArenaV2 internal arena;
    ReentrantUSDC internal usdc;

    address internal admin = makeAddr("admin");
    address internal buyer = makeAddr("buyer");
    address internal provider = makeAddr("provider");
    address internal attacker = makeAddr("attacker");
    address internal resolver = makeAddr("resolver");
    address internal treasury = makeAddr("treasury");
    address internal evaluator = makeAddr("evaluator");
    address internal stranger = makeAddr("stranger");

    uint256 internal constant AMOUNT = 100e6;
    uint256 internal constant FEE = 5e6; // 5% of AMOUNT
    uint64 internal constant REVIEW_HOURS = 35;
    bytes32 internal constant DELIVERABLE = keccak256("deliverable");
    bytes32 internal constant REASON = keccak256("reason");
    bytes32 internal constant POOL = keccak256("pool");
    uint256 internal constant PRINCIPAL = 100e6;

    uint256 internal listingId;
    uint256 internal attackerListingId;
    uint256 internal nextRef = 1;

    function setUp() public {
        identity = new OlympixIdentity();
        profiles = new AgonProfileRegistry(admin, address(identity));
        services = new AgonServiceRegistryV2(admin, address(profiles), admin);
        usdc = new ReentrantUSDC();
        escrow = new AgonJobEscrowV2(admin, address(usdc), address(services), resolver, treasury, REVIEW_HOURS, 500);
        vault = new AgonPrizeVault(admin, address(usdc), treasury);
        arena = new AgonArenaV2(admin, address(profiles), address(services), makeAddr("validation"), evaluator);

        identity.mint(provider, 42);
        identity.mint(attacker, 43);
        vm.startPrank(provider);
        profiles.bindProfile(42, "ipfs://profile");
        listingId = services.publish(
            42, keccak256("svc"), keccak256("manifest"), "ipfs://m", 1, AgonServiceRegistryV2.PaymentRail.Escrow
        );
        vm.stopPrank();
        vm.prank(attacker);
        attackerListingId = services.publish(
            43, keccak256("svc-a"), keccak256("manifest-a"), "ipfs://a", 1, AgonServiceRegistryV2.PaymentRail.X402
        );
        vm.prank(admin);
        services.setVerificationForVersion(listingId, 1, keccak256("manifest"), AgonServiceRegistryV2.Verification.Verified);

        usdc.mint(buyer, 1000e6);
        usdc.mint(admin, 1000e6);
        vm.prank(buyer);
        usdc.approve(address(escrow), type(uint256).max);
        vm.prank(admin);
        usdc.approve(address(vault), type(uint256).max);
    }

    // ------------------------------------------------------------------ helpers

    function _create() internal returns (uint256 id) {
        vm.prank(buyer);
        id = escrow.createJob(bytes32(nextRef++), listingId, keccak256("terms"), AMOUNT, 0);
    }

    function _submitted() internal returns (uint256 id) {
        id = _create();
        vm.startPrank(provider);
        escrow.acceptJob(id);
        escrow.submitJob(id, DELIVERABLE);
        vm.stopPrank();
    }

    function _disputed() internal returns (uint256 id) {
        id = _submitted();
        vm.prank(buyer);
        escrow.rejectSubmission(id, REASON);
        vm.prank(buyer);
        escrow.openDispute(id, REASON);
    }

    function _oneWinnerRoot(address winner, uint256 prize) internal pure returns (bytes32) {
        return keccak256(bytes.concat(keccak256(abi.encode(uint256(0), winner, prize))));
    }

    // ------------------------------------------------------------------ F-01 exitStaleDispute is open to anyone

    function test_F01_blockedBuyer_strangerEndsStaleDispute() public {
        uint256 id = _disputed();
        usdc.setBlocked(buyer, true);
        vm.warp(block.timestamp + escrow.RESOLVER_WINDOW() + 1);

        vm.prank(stranger);
        escrow.exitStaleDispute(id);

        assertEq(uint8(escrow.getJob(id).status), uint8(AgonJobEscrowV2.Status.Failed));
        assertEq(uint8(escrow.getJob(id).settlement), uint8(AgonJobEscrowV2.Settlement.BuyerRefunded));
        assertEq(escrow.credits(buyer), AMOUNT + FEE);
        assertEq(usdc.balanceOf(stranger), 0);
        assertEq(usdc.balanceOf(provider), 0);

        usdc.setBlocked(buyer, false);
        vm.prank(buyer);
        escrow.withdrawCredit();
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    function test_F01_staleExit_stillWaitsForTheResolverWindow() public {
        uint256 id = _disputed();
        vm.warp(escrow.disputedAt(id) + escrow.RESOLVER_WINDOW());
        vm.prank(stranger);
        vm.expectRevert(AgonJobEscrowV2.ResolverWindowOpen.selector);
        escrow.exitStaleDispute(id);

        vm.warp(block.timestamp + 1);
        vm.prank(resolver);
        vm.expectRevert(AgonJobEscrowV2.ResolverWindowClosed.selector);
        escrow.resolveDispute(id, true);
    }

    function test_F01_staleExit_refusesAJobThatIsNotDisputed() public {
        uint256 id = _submitted();
        vm.prank(stranger);
        vm.expectRevert(AgonJobEscrowV2.InvalidStatus.selector);
        escrow.exitStaleDispute(id);
    }

    function test_F01_staleExit_cannotRunTwice() public {
        uint256 id = _disputed();
        vm.warp(block.timestamp + escrow.RESOLVER_WINDOW() + 1);
        vm.prank(stranger);
        escrow.exitStaleDispute(id);
        vm.prank(stranger);
        vm.expectRevert(AgonJobEscrowV2.InvalidStatus.selector);
        escrow.exitStaleDispute(id);
    }

    function testFuzz_F01_anyCallerRefundsOnlyTheBuyer(address caller) public {
        vm.assume(caller.code.length == 0 && uint160(caller) > 0xffff);
        vm.assume(caller != buyer && caller != provider && caller != treasury && caller != resolver);
        uint256 id = _disputed();
        vm.warp(block.timestamp + escrow.RESOLVER_WINDOW() + 1);
        uint256 buyerBefore = usdc.balanceOf(buyer);
        // The caller may already hold test money (the fuzzer can pick the admin); it must gain nothing.
        uint256 callerBefore = usdc.balanceOf(caller);

        vm.prank(caller);
        escrow.exitStaleDispute(id);

        assertEq(usdc.balanceOf(buyer), buyerBefore + AMOUNT + FEE);
        assertEq(usdc.balanceOf(caller), callerBefore);
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    /// CI found this one: the admin starts with test money, so the caller's balance is checked for change, not for zero.
    function test_F01_callerWithMoneyEndsStaleDisputeAndGainsNothing() public {
        testFuzz_F01_anyCallerRefundsOnlyTheBuyer(admin);
    }

    // ------------------------------------------------------------------ F-02 request hash squatting (OPEN)

    function test_F02_open_anotherParticipantCanReserveARequestHash() public {
        bytes32 hash = keccak256("victim-validation-request");
        uint64 expiry = uint64(block.timestamp + 1 days);

        vm.prank(attacker);
        uint256 evalId =
            arena.requestEvaluation(hash, attackerListingId, keccak256("c"), keccak256("e"), keccak256("t"), expiry);

        vm.prank(provider);
        vm.expectRevert(AgonArena.RequestAlreadyUsed.selector);
        arena.requestEvaluation(hash, listingId, keccak256("c"), keccak256("e"), keccak256("t"), expiry);

        // Expiring the squatter's evaluation does not release the hash.
        vm.warp(expiry);
        arena.expireEvaluation(evalId);
        assertEq(arena.evaluationByRequestHash(hash), evalId);
        vm.prank(provider);
        vm.expectRevert(AgonArena.RequestAlreadyUsed.selector);
        arena.requestEvaluation(
            hash, listingId, keccak256("c"), keccak256("e"), keccak256("t"), uint64(block.timestamp + 1 days)
        );
    }

    // ------------------------------------------------------------------ F-04 fee to a blocked treasury at pool creation

    function test_F04_blockedTreasury_poolStillFunds() public {
        usdc.setBlocked(treasury, true);
        vm.prank(admin);
        vault.createPool(POOL, AgonPrizeVault.PoolKind.Arena, 1, admin, PRINCIPAL, 500);

        assertEq(uint8(vault.getPool(POOL).state), uint8(AgonPrizeVault.State.Funded));
        assertEq(vault.credits(treasury), 5e6);
        assertEq(vault.totalCredits(), 5e6);
        assertEq(usdc.balanceOf(treasury), 0);
        assertEq(usdc.balanceOf(address(vault)), PRINCIPAL + 5e6);

        usdc.setBlocked(treasury, false);
        vm.prank(treasury);
        vault.withdrawCredit();
        assertEq(usdc.balanceOf(treasury), 5e6);
        assertEq(vault.totalCredits(), 0);
        assertEq(usdc.balanceOf(address(vault)), PRINCIPAL);
    }

    function test_F04_healthyTreasury_getsTheFeeDirectly() public {
        vm.prank(admin);
        vault.createPool(POOL, AgonPrizeVault.PoolKind.Arena, 1, admin, PRINCIPAL, 500);
        assertEq(usdc.balanceOf(treasury), 5e6);
        assertEq(vault.credits(treasury), 0);
        assertEq(usdc.balanceOf(address(vault)), PRINCIPAL);
    }

    function test_F04_zeroFeePoolSendsNothingToTheTreasury() public {
        usdc.setBlocked(treasury, true);
        vm.prank(admin);
        vault.createPool(POOL, AgonPrizeVault.PoolKind.Arena, 1, admin, PRINCIPAL, 0);
        assertEq(vault.totalCredits(), 0);
    }

    // ------------------------------------------------------------------ F-05 payee after identity transfer (OPEN)

    function test_F05_open_newJobStillPaysTheFormerIdentityOwner() public {
        address newOwner = makeAddr("newOwner");
        vm.prank(provider);
        identity.transferFrom(provider, newOwner, 42);
        assertEq(profiles.currentOwner(42), newOwner);

        assertTrue(services.escrowEligible(listingId));
        uint256 id = _create();
        assertEq(escrow.getJob(id).provider, provider);
        assertTrue(escrow.getJob(id).provider != profiles.currentOwner(42));
    }

    // ------------------------------------------------------------------ F-06 arbitrary-send-erc20 (false positive)

    function test_F06_createPool_cannotSpendAnotherSponsorsApproval() public {
        address victim = makeAddr("victim");
        usdc.mint(victim, 500e6);
        vm.prank(victim);
        usdc.approve(address(vault), type(uint256).max);

        vm.prank(admin);
        vm.expectRevert(AgonPrizeVault.SponsorMustBeCaller.selector);
        vault.createPool(POOL, AgonPrizeVault.PoolKind.Arena, 1, victim, PRINCIPAL, 0);

        vm.prank(stranger);
        vm.expectRevert();
        vault.createPool(POOL, AgonPrizeVault.PoolKind.Arena, 1, victim, PRINCIPAL, 0);
        assertEq(usdc.balanceOf(victim), 500e6);
    }

    // ------------------------------------------------------------------ F-07 incorrect-equality (false positive)

    function test_F07_missingRecordsRevertWithTheirOwnError() public {
        vm.expectRevert(AgonJobEscrowV2.JobMissing.selector);
        escrow.getJob(0);
        vm.expectRevert(AgonJobEscrowV2.JobMissing.selector);
        escrow.getJob(999);
        vm.expectRevert(AgonServiceRegistryV2.ListingMissing.selector);
        services.getListing(0);
        vm.expectRevert(AgonServiceRegistryV2.InvalidVersion.selector);
        services.getVersion(listingId, 99);
        vm.expectRevert(AgonProfileRegistry.MissingIdentity.selector);
        profiles.getProfile(0);
        vm.expectRevert(AgonPrizeVault.PoolMissing.selector);
        vault.getPool(bytes32(0));
        vm.expectRevert(AgonArena.EvaluationMissing.selector);
        arena.getEvaluation(0);
        vm.expectRevert(AgonJobEscrowV2.NoPendingFeeChange.selector);
        escrow.applyProtocolFeeChange();
    }

    // ------------------------------------------------------------------ F-08, F-09, F-10 reentrancy (false positive)

    function test_F08_reentryDuringProviderPayoutIsBlocked() public {
        uint256 id = _submitted();
        usdc.arm(address(escrow), address(escrow), abi.encodeCall(escrow.withdrawCredit, ()));

        vm.prank(buyer);
        escrow.acceptSubmission(id);

        assertTrue(usdc.reentered());
        assertEq(bytes4(usdc.reentryResult()), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        assertEq(usdc.balanceOf(provider), AMOUNT);
        assertEq(usdc.balanceOf(treasury), FEE);
        assertEq(usdc.balanceOf(address(escrow)), 0);
        assertEq(escrow.totalCredits(), 0);
    }

    function test_F09_reentryDuringACreditedPayoutIsBlocked() public {
        uint256 id = _submitted();
        usdc.setBlocked(provider, true);
        usdc.arm(address(escrow), address(escrow), abi.encodeCall(escrow.withdrawCredit, ()));

        vm.prank(buyer);
        escrow.acceptSubmission(id);

        assertTrue(usdc.reentered());
        assertEq(bytes4(usdc.reentryResult()), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        assertEq(escrow.credits(provider), AMOUNT);
        assertEq(escrow.totalCredits(), AMOUNT);
        assertEq(usdc.balanceOf(address(escrow)), AMOUNT);
    }

    function test_F10_createPool_isNonReentrant() public {
        usdc.arm(admin, address(vault), abi.encodeCall(vault.withdrawCredit, ()));
        vm.prank(admin);
        vault.createPool(POOL, AgonPrizeVault.PoolKind.Arena, 1, admin, PRINCIPAL, 500);

        assertTrue(usdc.reentered());
        assertEq(bytes4(usdc.reentryResult()), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        assertEq(uint8(vault.getPool(POOL).state), uint8(AgonPrizeVault.State.Funded));
    }

    // ------------------------------------------------------------------ F-11 timestamp comparisons (false positive)

    function test_F11_failJob_edgeIsStrict() public {
        uint256 id = _create();
        vm.warp(escrow.effectiveAcceptanceDeadline(id));
        vm.expectRevert(AgonJobEscrowV2.AcceptanceWindowOpen.selector);
        escrow.failJob(id);
        vm.warp(block.timestamp + 1);
        escrow.failJob(id);
        assertEq(uint8(escrow.getJob(id).settlement), uint8(AgonJobEscrowV2.Settlement.BuyerRefunded));
    }

    function test_F11_reviewWindow_buyerOwnsTheLastSecond() public {
        uint256 id = _submitted();
        uint64 deadline = escrow.getJob(id).reviewDeadline;
        vm.warp(deadline);
        vm.expectRevert(AgonJobEscrowV2.ReviewWindowOpen.selector);
        escrow.autoAccept(id);
        vm.prank(buyer);
        escrow.acceptSubmission(id);

        uint256 id2 = _submitted();
        vm.warp(escrow.getJob(id2).reviewDeadline + 1);
        vm.prank(buyer);
        vm.expectRevert(AgonJobEscrowV2.ReviewWindowClosed.selector);
        escrow.acceptSubmission(id2);
        escrow.autoAccept(id2);
    }

    function test_F11_vault_rootPublishEdge() public {
        vm.prank(admin);
        vault.createPool(POOL, AgonPrizeVault.PoolKind.Arena, 1, admin, PRINCIPAL, 0);
        uint256 deadline = vault.rootPublishDeadline(POOL);
        vm.warp(deadline);
        vm.expectRevert(AgonPrizeVault.RootPublishWindowOpen.selector);
        vault.refundUnpublished(POOL);
        vm.warp(deadline + 1);
        vm.prank(admin);
        vm.expectRevert(AgonPrizeVault.RootPublishWindowClosed.selector);
        vault.publishPayoutRoot(POOL, keccak256("root"), 1, uint64(block.timestamp + 1 days));
        vault.refundUnpublished(POOL);
        assertEq(uint8(vault.getPool(POOL).state), uint8(AgonPrizeVault.State.Closed));
    }

    function test_F11_arena_expiryEdge() public {
        uint64 expiry = uint64(block.timestamp + 1 days);
        vm.prank(provider);
        uint256 id = arena.requestEvaluation(keccak256("h"), listingId, keccak256("c"), keccak256("e"), keccak256("t"), expiry);

        vm.warp(expiry - 1);
        vm.expectRevert(AgonArena.EvaluationNotExpired.selector);
        arena.expireEvaluation(id);

        vm.warp(expiry);
        vm.prank(evaluator);
        vm.expectRevert(AgonArena.InvalidExpiry.selector);
        arena.startEvaluation(id);
        arena.expireEvaluation(id);
        assertEq(uint8(arena.getEvaluation(id).state), uint8(AgonArena.State.Expired));
    }

    // ------------------------------------------------------------------ F-12 low-level call in _send (by design)

    function test_F12_escrowSend_creditsWhenTheTransferReverts() public {
        uint256 id = _submitted();
        usdc.setBlocked(provider, true);
        vm.prank(buyer);
        escrow.acceptSubmission(id);
        assertEq(escrow.credits(provider), AMOUNT);
        assertEq(uint8(escrow.getJob(id).status), uint8(AgonJobEscrowV2.Status.Complete));
    }

    function test_F12_escrowSend_paysDirectlyWhenTheTransferWorks() public {
        uint256 id = _submitted();
        vm.prank(buyer);
        escrow.acceptSubmission(id);
        assertEq(usdc.balanceOf(provider), AMOUNT);
        assertEq(escrow.totalCredits(), 0);
    }

    // ------------------------------------------------------------------ F-14 pause defers timeout refunds (OPEN)

    function test_F14_open_failJobStaysBlockedWhilePaused() public {
        uint256 id = _create();
        uint256 originalDeadline = escrow.effectiveAcceptanceDeadline(id);
        vm.prank(admin);
        escrow.pause();
        vm.warp(originalDeadline + 365 days);
        assertGt(escrow.effectiveAcceptanceDeadline(id), block.timestamp);
        vm.expectRevert(AgonJobEscrowV2.AcceptanceWindowOpen.selector);
        escrow.failJob(id);
        // The buyer's money is only released once the pauser resumes the escrow.
        vm.prank(admin);
        escrow.unpause();
        vm.warp(escrow.effectiveAcceptanceDeadline(id) + 1);
        escrow.failJob(id);
    }

    function test_F14_open_unpublishedRefundStaysBlockedWhilePaused() public {
        vm.prank(admin);
        vault.createPool(POOL, AgonPrizeVault.PoolKind.Arena, 1, admin, PRINCIPAL, 0);
        uint256 originalDeadline = vault.rootPublishDeadline(POOL);
        vm.prank(admin);
        vault.pause();
        vm.warp(originalDeadline + 365 days);
        vm.expectRevert(AgonPrizeVault.RootPublishWindowOpen.selector);
        vault.refundUnpublished(POOL);
    }

    // ------------------------------------------------------------------ F-15 fee applied ahead of a funding call (OPEN)

    function test_F15_open_aMaturedFeeChangeAppliesToAPendingFunding() public {
        vm.prank(admin);
        escrow.scheduleProtocolFeeChange(1000);
        vm.warp(block.timestamp + escrow.PROTOCOL_FEE_CHANGE_DELAY());
        // The buyer prepared createJob when the fee was 5 percent; anyone may apply the change first.
        vm.prank(stranger);
        escrow.applyProtocolFeeChange();
        uint256 id = _create();
        assertEq(escrow.getJob(id).feeBps, 1000);
        assertEq(escrow.getJob(id).fee, 10e6);
    }

    // ------------------------------------------------------------------ F-16 fee change cancel until applied (docs fixed)

    function test_F16_feeChangeCanBeCancelledUntilItIsApplied() public {
        vm.prank(admin);
        escrow.scheduleProtocolFeeChange(1000);
        vm.warp(block.timestamp + escrow.PROTOCOL_FEE_CHANGE_DELAY() + 1 days);
        vm.prank(admin);
        escrow.cancelProtocolFeeChange();
        assertEq(escrow.pendingProtocolFeeEffectiveAt(), 0);
        assertEq(escrow.protocolFeeBps(), 500);

        vm.prank(admin);
        escrow.scheduleProtocolFeeChange(1000);
        vm.warp(block.timestamp + escrow.PROTOCOL_FEE_CHANGE_DELAY());
        escrow.applyProtocolFeeChange();
        vm.prank(admin);
        vm.expectRevert(AgonJobEscrowV2.NoPendingFeeChange.selector);
        escrow.cancelProtocolFeeChange();
        assertEq(escrow.protocolFeeBps(), 1000);
    }

    // ------------------------------------------------------------------ F-13 registry matches the interface (open)

    function test_F13_registryAnswersTheInterfaceItDoesNotInherit() public view {
        IAgonServiceRegistry viaInterface = IAgonServiceRegistry(address(services));
        IAgonServiceRegistry.Listing memory a = viaInterface.getListing(listingId);
        AgonServiceRegistryV2.Listing memory b = services.getListing(listingId);
        assertEq(a.listingId, b.listingId);
        assertEq(a.agentId, b.agentId);
        assertEq(a.manifestHash, b.manifestHash);
        assertEq(uint8(a.status), uint8(b.status));
        assertEq(uint8(a.verification), uint8(b.verification));
        assertEq(uint8(a.paymentRail), uint8(b.paymentRail));
        assertEq(a.providerSnapshot, b.providerSnapshot);
        assertEq(viaInterface.escrowEligible(listingId), services.escrowEligible(listingId));
    }
}

/// @notice F-12: the vault's `_send` accepts a token that returns nothing and credits one that returns
///         false or a short answer.
contract OlympixOddTokenTest is Test {
    AgonPrizeVault internal vault;
    OddReturnToken internal token;
    address internal admin = makeAddr("admin");
    address internal treasury = makeAddr("treasury");
    address internal winner = makeAddr("winner");
    bytes32 internal constant POOL = keccak256("pool");

    function setUp() public {
        token = new OddReturnToken();
        vault = new AgonPrizeVault(admin, address(token), treasury);
        token.mint(admin, 1000e6);
        vm.startPrank(admin);
        token.approve(address(vault), type(uint256).max);
        vault.createPool(POOL, AgonPrizeVault.PoolKind.Arena, 1, admin, 100e6, 0);
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(uint256(0), winner, uint256(60e6)))));
        vault.publishPayoutRoot(POOL, leaf, 60e6, uint64(block.timestamp + 1 days));
        vm.stopPrank();
    }

    function _claim() internal {
        vault.claim(POOL, 0, winner, 60e6, new bytes32[](0));
    }

    function test_F12_noReturnTokenIsPaidDirectly() public {
        token.setMode(OddReturnToken.Mode.NoReturn);
        _claim();
        assertEq(token.balanceOf(winner), 60e6);
        assertEq(vault.credits(winner), 0);
    }

    function test_F12_returnFalseIsCreditedNotLost() public {
        token.setMode(OddReturnToken.Mode.ReturnFalse);
        _claim();
        assertEq(token.balanceOf(winner), 0);
        assertEq(vault.credits(winner), 60e6);
        assertEq(vault.totalCredits(), 60e6);
    }

    function test_F12_shortReturnIsCredited() public {
        token.setMode(OddReturnToken.Mode.ShortReturn);
        _claim();
        assertEq(vault.credits(winner), 60e6);
    }
}
