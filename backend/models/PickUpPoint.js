const mongoose = require('mongoose');

const pickUpPointSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  address: {
    type: String,
    required: true
  },
  city: {
    type: String,
    required: true
  },
  phone: {
    type: String,
    default: ''
  },
  workingHours: {
    type: String,
    default: 'Пн-Вс 9:00-21:00'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  coordinates: {
    lat: { type: Number },
    lng: { type: Number }
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('PickUpPoint', pickUpPointSchema);