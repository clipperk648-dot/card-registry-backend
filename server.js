const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// MongoDB Connection
const MONGODB_URI = process.env.MONGODB_URI;

mongoose.connect(MONGODB_URI)
  .then(() => console.log('✅ Connected to MongoDB Atlas'))
  .catch(err => console.error('❌ MongoDB connection error:', err));

// Card Schema
const cardSchema = new mongoose.Schema({
  cardNumber: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  submittedAt: {
    type: Date,
    default: Date.now
  }
});

const Card = mongoose.model('Card', cardSchema);

// Routes

// Health check
app.get('/', (req, res) => {
  res.json({ 
    message: 'Card Registry API is running',
    status: 'online',
    timestamp: new Date().toISOString()
  });
});

// Submit a card number
app.post('/api/cards', async (req, res) => {
  try {
    const { cardNumber } = req.body;

    if (!cardNumber) {
      return res.status(400).json({ 
        success: false,
        error: 'Card number is required' 
      });
    }

    const existingCard = await Card.findOne({ cardNumber });
    if (existingCard) {
      return res.status(409).json({ 
        success: false,
        error: 'Card number already registered',
        submittedAt: existingCard.submittedAt
      });
    }

    const card = new Card({ cardNumber });
    await card.save();

    res.status(201).json({ 
      success: true,
      message: 'Card registered successfully',
      id: card._id,
      submittedAt: card.submittedAt
    });
  } catch (error) {
    console.error('Error submitting card:', error);
    res.status(500).json({ 
      success: false,
      error: 'Server error' 
    });
  }
});

// Get all cards
app.get('/api/cards', async (req, res) => {
  try {
    const cards = await Card.find().sort({ submittedAt: -1 });
    res.json({ 
      success: true,
      count: cards.length, 
      cards 
    });
  } catch (error) {
    console.error('Error fetching cards:', error);
    res.status(500).json({ 
      success: false,
      error: 'Server error' 
    });
  }
});

// Check if a card exists
app.get('/api/cards/check/:cardNumber', async (req, res) => {
  try {
    const card = await Card.findOne({ cardNumber: req.params.cardNumber });
    
    if (!card) {
      return res.json({ 
        success: true,
        exists: false 
      });
    }
    
    res.json({ 
      success: true,
      exists: true, 
      submittedAt: card.submittedAt 
    });
  } catch (error) {
    console.error('Error checking card:', error);
    res.status(500).json({ 
      success: false,
      error: 'Server error' 
    });
  }
});

// Get total count
app.get('/api/cards/count', async (req, res) => {
  try {
    const count = await Card.countDocuments();
    res.json({ 
      success: true,
      count 
    });
  } catch (error) {
    console.error('Error counting cards:', error);
    res.status(500).json({ 
      success: false,
      error: 'Server error' 
    });
  }
});

// Delete a card
app.delete('/api/cards/:cardNumber', async (req, res) => {
  try {
    const result = await Card.findOneAndDelete({ cardNumber: req.params.cardNumber });
    
    if (!result) {
      return res.status(404).json({ 
        success: false,
        error: 'Card not found' 
      });
    }
    
    res.json({ 
      success: true,
      message: 'Card deleted successfully' 
    });
  } catch (error) {
    console.error('Error deleting card:', error);
    res.status(500).json({ 
      success: false,
      error: 'Server error' 
    });
  }
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📡 API available at http://localhost:${PORT}`);
});
