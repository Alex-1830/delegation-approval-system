
const express = require("express");
const ApprovalRequest = require("../models/ApprovalRequest");
const User = require("../models/User");
const { protect, authorizeRoles } = require("../middleware/authMiddleware");

const router = express.Router();

// @route   GET /api/approvals/managers
// @desc    Get all available managers
// @access  REQUESTER
router.get(
  "/managers",
  protect,
  authorizeRoles("REQUESTER"),
  async (req, res) => {
    try {
      const managers = await User.find({ role: "MANAGER" })
        .select("name email");

      return res.status(200).json({ managers });
    } catch (error) {
      return res.status(500).json({
        message: "Failed to fetch managers.",
        error: error.message
      });
    }
  }
);

// @route   POST /api/approvals
// @desc    Requester creates an approval request
// @access  REQUESTER
router.post("/", protect, authorizeRoles("REQUESTER"), async (req, res) => {
  try {
    const { title, description, managerId } = req.body;

    if (!title || !description || !managerId) {
      return res.status(400).json({
        message: "Title, description and manager are required."
      });
    }


    const manager = await User.findOne({
      _id: managerId,
      role: "MANAGER"
    });

    if (!manager) {
      return res.status(404).json({
        message: "Manager not found."
      });
    }

    const request = await ApprovalRequest.create({
      requester: req.user._id,
      manager: manager._id,
      title: title.trim(),
      description: description.trim()
    });

    return res.status(201).json({
      message: "Approval request created successfully.",
      request
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to create approval request.",
      error: error.message
    });
  }
});

// @route   GET /api/approvals/my-requests
// @desc    Requester views their own requests
// @access  REQUESTER
router.get(
  "/my-requests",
  protect,
  authorizeRoles("REQUESTER"),
  async (req, res) => {
    try {
      const requests = await ApprovalRequest.find({
        requester: req.user._id
      })
        .populate("manager", "name email")
        .populate("decisionBy", "name email")
        .sort({ createdAt: -1 });

      return res.status(200).json({ requests });
    } catch (error) {
      return res.status(500).json({
        message: "Failed to fetch your requests.",
        error: error.message
      });
    }
  }
);

// @route   GET /api/approvals/manager
// @desc    Manager views requests assigned to them
// @access  MANAGER
router.get(
  "/manager",
  protect,
  authorizeRoles("MANAGER"),
  async (req, res) => {
    try {
      const requests = await ApprovalRequest.find({
        manager: req.user._id
      })
        .populate("requester", "name email")
        .sort({ createdAt: -1 });

      return res.status(200).json({ requests });
    } catch (error) {
      return res.status(500).json({
        message: "Failed to fetch manager requests.",
        error: error.message
      });
    }
  }
);

// @route   PATCH /api/approvals/:id/decision
// @desc    Manager approves or rejects a request
// @access  MANAGER
router.patch(
  "/:id/decision",
  protect,
  authorizeRoles("MANAGER"),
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
        manager: req.user._id,
        status: "PENDING"
      });

      if (!request) {
        return res.status(404).json({
          message: "Pending approval request not found."
        });
      }

      request.status = status;
      request.decisionBy = req.user._id;
      request.decisionAt = new Date();
      request.comments = comments || "";

      await request.save();

      return res.status(200).json({
        message: `Request ${status.toLowerCase()} successfully.`,
        request
      });
    } catch (error) {
      return res.status(500).json({
        message: "Failed to update approval decision.",
        error: error.message
      });
    }
  }
);

module.exports = router;
