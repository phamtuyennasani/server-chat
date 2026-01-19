const mongoose = require('mongoose');

const LicenseSchema = new mongoose.Schema({
    key: { type: String, required: true, unique: true },
    domain: { type: String, required: true }, // e.g. 'example.com' or 'localhost'
    client_name: String,
    is_active: { type: Boolean, default: true },
    created_at: { type: Date, default: Date.now }
});

module.exports = mongoose.model('License', LicenseSchema);
