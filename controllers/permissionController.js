const Permission = require('../models/Permission');
const Department = require('../models/Department');

// Get all permissions
exports.getPermissions = async (req, res) => {
    try {
        const permissions = await Permission.find().populate('department_id').populate('allowed_chat_with');
        res.json(permissions);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

// Initialize or Update Permission for a Department
exports.updatePermission = async (req, res) => {
    const { department_id, allowed_chat_with } = req.body;
    try {
        let permission = await Permission.findOne({ department_id });

        if (permission) {
            permission.allowed_chat_with = allowed_chat_with;
            await permission.save();
        } else {
            permission = new Permission({
                department_id,
                allowed_chat_with
            });
            await permission.save();
        }

        res.json(permission);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
};
