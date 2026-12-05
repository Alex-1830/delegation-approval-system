
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { protect, authorizeRoles } = require("../middleware/authMiddleware");

const router = express.Router();

// Generate JWT
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: "1d"
  });
};

// Public registration: REQUESTER only
router.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        message: "Name, email and password are required."
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        message: "Password must contain at least 8 characters."
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({
      email: normalizedEmail
    });

    if (existingUser) {
      return res.status(409).json({
        message: "Email is already registered."
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: "REQUESTER"
    });

    return res.status(201).json({
      message: "Requester registration successful.",
      token: generateToken(user._id),
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "Email is already registered."
      });
    }

    return res.status(500).json({
      message: "Registration failed."
    });
  }
});

// One-time initial manager creation
router.post("/setup-manager", async (req, res) => {
  try {
    const setupKey = req.headers["x-setup-key"];

    if (
      !process.env.MANAGER_SETUP_KEY ||
      setupKey !== process.env.MANAGER_SETUP_KEY
    ) {
      return res.status(403).json({
        message: "Invalid setup key."
      });
    }

    const existingManager = await User.findOne({
      role: "MANAGER"
    });

    if (existingManager) {
      return res.status(403).json({
        message: "Initial manager has already been created."
      });
    }

    const { name, email, password } = req.body;

    if (!name || !email || !password || password.length < 8) {
      return res.status(400).json({
        message: "Provide valid name, email and password (minimum 8 characters)."
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({
      email: normalizedEmail
    });

    if (existingUser) {
      return res.status(409).json({
        message: "Email is already registered."
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const manager = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: "MANAGER"
    });

    return res.status(201).json({
      message: "Initial manager created successfully.",
      user: {
        id: manager._id,
        name: manager.name,
        email: manager.email,
        role: manager.role
      }
    });
  } catch (error) {
    return res.status(500).json({
      message: "Manager setup failed."
    });
  }
});

// Manager creates delegate accounts
router.post(
  "/create-delegate",
  protect,
  authorizeRoles("MANAGER"),
  async (req, res) => {
    try {
      const { name, email, password } = req.body;

      if (!name || !email || !password || password.length < 8) {
        return res.status(400).json({
          message: "Provide valid name, email and password (minimum 8 characters)."
        });
      }

      const normalizedEmail = email.trim().toLowerCase();

      const existingUser = await User.findOne({
        email: normalizedEmail
      });

      if (existingUser) {
        return res.status(409).json({
          message: "Email is already registered."
        });
      }

      const hashedPassword = await bcrypt.hash(password, 12);

      const delegate = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        password: hashedPassword,
        role: "DELEGATE"
      });

      return res.status(201).json({
        message: "Delegate account created successfully.",
        user: {
          id: delegate._id,
          name: delegate.name,
          email: delegate.email,
          role: delegate.role
        }
      });
    } catch (error) {
      return res.status(500).json({
        message: "Delegate creation failed."
      });
    }
  }
);

// Login
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: "Email and password are required."
      });
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase()
    }).select("+password");

    if (!user) {
      return res.status(401).json({
        message: "Invalid email or password."
      });
    }

    const isPasswordCorrect = await bcrypt.compare(
      password,
      user.password
    );

    if (!isPasswordCorrect) {
      return res.status(401).json({
        message: "Invalid email or password."
      });
    }

    return res.status(200).json({
      message: "Login successful.",
      token: generateToken(user._id),
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    return res.status(500).json({
      message: "Login failed."
    });
  }
});

module.exports = router;
