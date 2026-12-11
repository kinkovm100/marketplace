const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
  buyer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  items: [{
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true
    },
    quantity: {
      type: Number,
      required: true,
      min: 1
    },
    price: {
      type: Number,
      required: true
    }
  }],
  totalAmount: {
    type: Number,
    required: true,
    min: 0
  },
  status: {
    type: String,
    enum: ['pending', 'confirmed', 'shipped', 'completed', 'cancelled'],
    default: 'pending'
  },
  shippingAddress: {
    name: { type: String, default: '' },
    phone: { type: String, default: '' },
    street: { type: String, default: '' },
    city: { type: String, default: '' },
    state: { type: String, default: '' },
    zipCode: { type: String, default: '' },
    country: { type: String, default: '' },
    delivery: { 
      type: String, 
      enum: ['courier', 'pickup', 'post'],
      default: 'courier'
    },
    payment: {
      type: String,
      enum: ['card', 'cash', 'sbp'],
      default: 'card'
    },
    pickupPointId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PickUpPoint',
      default: null
    },
    promo: {
      type: String,
      default: null
    }
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// ✅ НОВЫЙ СИНТАКСИС: async функция без параметра next
orderSchema.pre('save', async function() {
  this.updatedAt = Date.now();
});

module.exports = mongoose.model('Order', orderSchema);