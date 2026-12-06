
const express = require("express");
const Delegation = require("../models/Delegation");
const User = require("../models/User");
const { protect, authorizeRoles } = require("../middleware/authMiddleware");


const router = express.Router();

// @route   GET /api/delegations/delegates
// @desc    Manager views available delegate accounts
// @access  MANAGER
router.get(
  "/delegates",
  protect,
  authorizeRoles("MANAGER"),
  async (req, res) => {
    try {
      const delegates = await User.find({ role: "DELEGATE" })
        .select("name email");

      return res.status(200).json({ delegates });
    } catch (error) {
      return res.status(500).json({
        message: "Failed to fetch delegates.",
        error: error.message
      });
    }
  }
);

// @route   POST /api/delegations
// @desc    Manager assigns approval authority to a delegate
// @access  MANAGER
router.post(
  "/",
  protect,
  authorizeRoles("MANAGER"),
  async (req, res) => {
    try {
      const { delegateId, startDate, endDate } = req.body;

      if (!delegateId || !startDate || !endDate) {
        return res.status(400).json({
          message: "Delegate, start date and end date are required."
        });
      }

      const start = new Date(startDate);
      const end = new Date(endDate);

      if (
        Number.isNaN(start.getTime()) ||
        Number.isNaN(end.getTime()) ||
        end <= start
      ) {
        return res.status(400).json({
          message: "Please provide valid dates. End date must be after start date."
        });
      }

      const delegate = await User.findOne({
        _id: delegateId,
        role: "DELEGATE"
      });

      if (!delegate) {
        return res.status(404).json({
          message: "Delegate account not found."
        });
      }

      // Prevent overlapping active delegations for this manager.
      const overlappingDelegation = await Delegation.findOne({
        manager: req.user._id,
        isActive: true,
        startDate: { $lte: end },
        endDate: { $gte: start }
      });

      if (overlappingDelegation) {
        return res.status(409).json({
          message: "An active delegation already exists during this period."
        });
      }

      const delegation = await Delegation.create({
        manager: req.user._id,
        delegate: delegate._id,
        startDate: start,
        endDate: end,
        isActive: true
      });

      return res.status(201).json({
        message: "Delegation created successfully.",
        delegation
      });
    } catch (error) {
      return res.status(500).json({
        message: "Failed to create delegation.",
        error: error.message
      });
    }
  }
);

// @route   GET /api/delegations/manager
// @desc    Manager views delegations created by them
// @access  MANAGER
router.get(
  "/manager",
  protect,
  authorizeRoles("MANAGER"),
  async (req, res) => {
    try {
      const delegations = await Delegation.find({
        manager: req.user._id
      })
        .populate("delegate", "name email")
        .sort({ createdAt: -1 });

      return res.status(200).json({ delegations });
    } catch (error) {
      return res.status(500).json({
        message: "Failed to fetch delegations.",
        error: error.message
      });
    }
  }
);

// @route   GET /api/delegations/my-delegations
// @desc    Delegate views authority assigned to them
// @access  DELEGATE
router.get(
  "/my-delegations",
  protect,
  authorizeRoles("DELEGATE"),
  async (req, res) => {
    try {
      const delegations = await Delegation.find({
        delegate: req.user._id
      })
        .populate("manager", "name email")
        .sort({ startDate: -1 });

      return res.status(200).json({ delegations });
    } catch (error) {
      return res.status(500).json({
        message: "Failed to fetch your delegations.",
        error: error.message
      });
    }
  }
);

// @route   PATCH /api/delegations/:id/deactivate
// @desc    Manager deactivates their delegation
// @access  MANAGER
router.patch(
  "/:id/deactivate",
  protect,
  authorizeRoles("MANAGER"),
  async (req, res) => {
    try {
      const delegation = await Delegation.findOne({
        _id: req.params.id,
        manager: req.user._id,
        isActive: true
      });

      if (!delegation) {
        return res.status(404).json({
          message: "Active delegation not found."
        });
      }

      delegation.isActive = false;
      await delegation.save();

      return res.status(200).json({
        message: "Delegation deactivated successfully.",
        delegation
      });
    } catch (error) {
      return res.status(500).json({
        message: "Failed to deactivate delegation.",
        error: error.message
      });
    }
  }
);

module.exports = router;
