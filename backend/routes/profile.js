
const express = require('express');
const authenticateToken = require('../middleware/authMiddleware');
const User = require('../models/User');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Set up multer for handling file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 }, // File size limit: 2MB
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('File must be an image'), false);
    }
    cb(null, true);
  }
});

const router = express.Router();

// GET profile - Fetch user profile
router.get('/profile', authenticateToken, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });
    
    res.json({
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      bio: user.bio,
      favoriteGenre: user.favoriteGenre,
      location: user.location,
      birthdate: user.birthdate,
      profileImage: user.profileImage || null
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

// PUT profile - Update user profile (including image)
router.put('/profile', authenticateToken, upload.single('profileImage'), async (req, res) => {
  try {
    const { displayName, fullName, bio, favoriteGenre, location, birthdate } = req.body;
    const user = await User.findByPk(req.user.userId);

    if (!user) return res.status(404).json({ error: 'User not found' });

    // Update user's profile information (allow clearing optional fields with empty string/null)
    if (typeof displayName === 'string' && displayName.trim() !== '') {
      user.username = displayName.trim();
    }
    if (fullName !== undefined) {
      user.fullName = typeof fullName === 'string' && fullName.trim() !== '' ? fullName.trim() : null;
    }
    if (bio !== undefined) {
      user.bio = typeof bio === 'string' && bio.trim() !== '' ? bio.trim() : null;
    }
    if (favoriteGenre !== undefined) {
      user.favoriteGenre = typeof favoriteGenre === 'string' && favoriteGenre.trim() !== '' ? favoriteGenre.trim() : null;
    }
    if (location !== undefined) {
      user.location = typeof location === 'string' && location.trim() !== '' ? location.trim() : null;
    }

    // Ensure birthdate is valid (only update when field is provided)
    if (birthdate !== undefined) {
      if (birthdate && !isNaN(Date.parse(birthdate))) {
        user.birthdate = birthdate;
      } else {
        user.birthdate = null;
      }
    }

    // Handle file upload if a new image is uploaded
    if (req.file) {
      const result = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: 'cinereviews/avatars',
            cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
            api_key: process.env.CLOUDINARY_API_KEY,
            api_secret: process.env.CLOUDINARY_API_SECRET,
          },
          (error, result) => {
            if (error) return reject(error);
            resolve(result);
          }
        );
        stream.end(req.file.buffer);
      });
      user.profileImage = result.secure_url;
    }

    // Save the updated user profile
    await user.save();

    res.json({ message: 'Profile updated successfully' });
  } catch (err) {
    console.error('Error updating profile:', err);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

module.exports = router;
