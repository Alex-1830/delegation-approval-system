
const express = require("express");
const ApprovalRequest = require("../models/ApprovalRequest");
const Delegation = require("../models/Delegation");
const { protect, authorizeRoles } = require("../middleware/authMiddleware");

const router = express.Router();

// @route   GET /api/delegate/requests
// @desc    Delegate views requests assigned through active delegations
// @access  DELEGATE
router.get(
  "/requests",
  protect,
  authorizeRoles("DELEGATE"),
  async (req, res) => {
    try {
      const now = new Date();

      // Find delegations that are active right now.
      const activeDelegations = await Delegation.find({
        delegate: req.user._id,
        isActive: true,
        startDate: { $lte: now },
        endDate: { $gte: now }
      });

      const managerIds = activeDelegations.map(
        (delegation) => delegation.manager
      );

      if (managerIds.length === 0) {
        return res.status(200).json({
          message: "No active delegations found.",
          requests: []
        });
      }

      // Find pending requests belonging to those managers.
      const requests = await ApprovalRequest.find({
        manager: { $in: managerIds },
        status: "PENDING"
      })
        .populate("requester", "name email")
        .populate("manager", "name email")
        .sort({ createdAt: -1 });

      return res.status(200).json({ requests });
    } catch (error) {
      return res.status(500).json({
        message: "Failed to fetch delegated requests.",
        error: error.message
      });
    }
  }
);

// @route   PATCH /api/delegate/requests/:id/decision
// @desc    Delegate approves or rejects a request during an active delegation
// @access  DELEGATE
router.patch(
  "/requests/:id/decision",
  protect,
  authorizeRoles("DELEGATE"),
  async (req, res) => {
    try {
      const { status, comments } = req.body;

      if (!["APPROVED", "REJECTED"].includes(status)) {
        return res.status(400).json({
          message: "Status must be APPROVED or REJECTED."
        });
      }

      const request = await ApprovalRequest.findOne({
        _id: req.params.id,
        status: "PENDING"
      });

      if (!request) {
        return res.status(404).json({
          message: "Pending approval request not found."
        });
      }

      const now = new Date();

      // Verify that this delegate has authority from this request's manager.
      const activeDelegation = await Delegation.findOne({
        manager: request.manager,
        delegate: req.user._id,
        isActive: true,
        startDate: { $lte: now },
        endDate: { $gte: now }
      });

      // Reject approval attempts outside the active delegation period.
      if (!activeDelegation) {
        return res.status(403).json({
          message: "You are not authorized to decide this request. No active delegation exists."
        });
      }

      request.status = status;
      request.decisionBy = req.user._id;
      request.decisionAt = now;
      request.comments = comments || "";

      await request.save();

      return res.status(200).json({
        message: `Request ${status.toLowerCase()} successfully.`,
        request
      });
    } catch (error) {
      return res.status(500).json({
        message: "Failed to process delegated approval.",
        error: error.message
      });
    }
  }
);

module.exports = router;
