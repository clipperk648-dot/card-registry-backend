const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// MongoDB Connection
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb+srv://John:Fuck@cluster0.evuwqpu.mongodb.net/card-registry?retryWrites=true&w=majority&appName=Cluster0';

mongoose.connect(MONGODB_URI)
  .then(() => console.log('✅ Connected to MongoDB Atlas'))
  .catch(err => console.error('❌ MongoDB connection error:', err));

// Card Schema with alphanumeric validation
const cardSchema = new mongoose.Schema({
  cardNumber: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    validate: {
      validator: function(v) {
        // Allow letters, numbers, spaces, and dashes
        return /^[a-zA-Z0-9\s\-]+$/.test(v);
      },
      message: props => `${props.value} contains invalid characters. Only letters, numbers, spaces, and dashes are allowed.`
    }
  },
  submittedAt: {
    type: Date,
    default: Date.now
  }
});

// Create index for faster queries
cardSchema.index({ cardNumber: 1 });

const Card = mongoose.model('Card', cardSchema);

// Routes

// Health check
app.get('/', (req, res) => {
  res.json({ 
    message: 'Card Registry API is running',
    status: 'online',
    timestamp: new Date().toISOString(),
    endpoints: {
      submit: 'POST /api/cards',
      getAll: 'GET /api/cards',
      check: 'GET /api/cards/check/:cardNumber',
      count: 'GET /api/cards/count',
      delete: 'DELETE /api/cards/:cardNumber'
    }
  });
});

// Submit a card number (ACCEPTS ALPHANUMERIC)
app.post('/api/cards', async (req, res) => {
  try {
    const { cardNumber } = req.body;

    // Validate input exists
    if (!cardNumber) {
      return res.status(400).json({ 
        success: false,
        error: 'Card number is required' 
      });
    }

    // Validate type
    if (typeof cardNumber !== 'string') {
      return res.status(400).json({ 
        success: false,
        error: 'Card number must be a string' 
      });
    }

    // Validate alphanumeric (letters, numbers, spaces, dashes only)
    const alphanumericRegex = /^[a-zA-Z0-9\s\-]+$/;
    if (!alphanumericRegex.test(cardNumber)) {
      return res.status(400).json({ 
        success: false,
        error: 'Card number must contain only letters, numbers, spaces, and dashes' 
      });
    }

    // Clean up: trim and normalize spaces
    const cleanedCardNumber = cardNumber.trim().replace(/\s+/g, ' ');

    // Validate length (between 4 and 50 characters)
    if (cleanedCardNumber.length < 4 || cleanedCardNumber.length > 50) {
      return res.status(400).json({ 
        success: false,
        error: 'Card number must be between 4 and 50 characters' 
      });
    }

    // Check if card already exists (case-insensitive)
    const existingCard = await Card.findOne({ 
      cardNumber: { $regex: new RegExp(`^${cleanedCardNumber}$`, 'i') }
    });
    
    if (existingCard) {
      return res.status(409).json({ 
        success: false,
        error: 'Card number already registered',
        submittedAt: existingCard.submittedAt
      });
    }

    // Create new card entry
    const card = new Card({ cardNumber: cleanedCardNumber });
    await card.save();

    console.log(`✅ Card registered: ${cleanedCardNumber}`);

    res.status(201).json({ 
      success: true,
      message: 'Card registered successfully',
      id: card._id,
      submittedAt: card.submittedAt,
      cardNumber: card.cardNumber
    });
  } catch (error) {
    console.error('Error submitting card:', error);
    
    // Handle duplicate key error (MongoDB unique constraint)
    if (error.code === 11000) {
      return res.status(409).json({ 
        success: false,
        error: 'Card number already registered' 
      });
    }

    // Handle validation errors
    if (error.name === 'ValidationError') {
      return res.status(400).json({ 
        success: false,
        error: error.message 
      });
    }

    res.status(500).json({ 
      success: false,
      error: 'Server error' 
    });
  }
});

// Get all cards (with optional pagination)
app.get('/api/cards', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 100;
    const skip = (page - 1) * limit;

    const cards = await Card.find()
      .sort({ submittedAt: -1 })
      .skip(skip)
      .limit(limit);
    
    const total = await Card.countDocuments();

    res.json({ 
      success: true,
      count: cards.length,
      total: total,
      page: page,
      totalPages: Math.ceil(total / limit),
      cards: cards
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
    const cardNumber = req.params.cardNumber;
    
    if (!cardNumber) {
      return res.status(400).json({ 
        success: false,
        error: 'Card number parameter is required' 
      });
    }

    // Case-insensitive search
    const card = await Card.findOne({ 
      cardNumber: { $regex: new RegExp(`^${cardNumber}$`, 'i') }
    });
    
    if (!card) {
      return res.json({ 
        success: true,
        exists: false 
      });
    }
    
    res.json({ 
      success: true,
      exists: true, 
      submittedAt: card.submittedAt,
      cardNumber: card.cardNumber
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
      count: count
    });
  } catch (error) {
    console.error('Error counting cards:', error);
    res.status(500).json({ 
      success: false,
      error: 'Server error' 
    });
  }
});

// Delete a card (case-insensitive)
app.delete('/api/cards/:cardNumber', async (req, res) => {
  try {
    const cardNumber = req.params.cardNumber;
    
    if (!cardNumber) {
      return res.status(400).json({ 
        success: false,
        error: 'Card number parameter is required' 
      });
    }

    const result = await Card.findOneAndDelete({ 
      cardNumber: { $regex: new RegExp(`^${cardNumber}$`, 'i') }
    });
    
    if (!result) {
      return res.status(404).json({ 
        success: false,
        error: 'Card not found' 
      });
    }
    
    console.log(`🗑️ Card deleted: ${cardNumber}`);
    
    res.json({ 
      success: true,
      message: 'Card deleted successfully',
      cardNumber: result.cardNumber
    });
  } catch (error) {
    console.error('Error deleting card:', error);
    res.status(500).json({ 
      success: false,
      error: 'Server error' 
    });
  }
});

// Delete all cards (use with caution - maybe add authentication later)
app.delete('/api/cards', async (req, res) => {
  try {
    const result = await Card.deleteMany({});
    
    console.log(`🗑️ All cards deleted: ${result.deletedCount} cards`);
    
    res.json({ 
      success: true,
      message: `Successfully deleted ${result.deletedCount} cards`,
      deletedCount: result.deletedCount
    });
  } catch (error) {
    console.error('Error deleting all cards:', error);
    res.status(500).json({ 
      success: false,
      error: 'Server error' 
    });
  }
});

// 404 handler for undefined routes
app.use((req, res) => {
  res.status(404).json({ 
    success: false,
    error: 'Endpoint not found',
    availableEndpoints: {
      health: 'GET /',
      submit: 'POST /api/cards',
      getAll: 'GET /api/cards',
      check: 'GET /api/cards/check/:cardNumber',
      count: 'GET /api/cards/count',
      delete: 'DELETE /api/cards/:cardNumber'
    }
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ 
    success: false,
    error: 'Internal server error' 
  });
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════╗
║   🚀 Card Registry API Server         ║
║                                        ║
║   Port: ${PORT}                        ║
║   MongoDB: Connected                   ║
║   Status: Running                      ║
║                                        ║
║   API: http://localhost:${PORT}        ║
╚════════════════════════════════════════╝
  `);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n⏹️ Shutting down gracefully...');
  await mongoose.connection.close();
  console.log('✅ MongoDB connection closed');
  process.exit(0);
});


