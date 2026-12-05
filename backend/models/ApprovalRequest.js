
const mongoose = require("mongoose");

const approvalRequestSchema = new mongoose.Schema(
  {
    requester: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    manager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    title: {
      type: String,
      required: true,
      trim: true
    },

    description: {
      type: String,
      required: true,
      trim: true
    },

    status: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED"],
      default: "PENDING"
    },

    decisionBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    decisionAt: {
      type: Date,
      default: null
    },

    comments: {
      type: String,
      default: ""
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model(
  "ApprovalRequest",
  approvalRequestSchema
);
