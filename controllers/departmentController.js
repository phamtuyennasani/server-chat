const Department = require('../models/Department');

// Get all departments
exports.getDepartments = async (req, res) => {
    try {
        const departments = await Department.find().sort({ createdAt: -1 });
        res.json(departments);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

// Create a new department
exports.createDepartment = async (req, res) => {
    const { name, code, description } = req.body;
    try {
        const newDepartment = new Department({ name, code, description });
        await newDepartment.save();
        res.status(201).json(newDepartment);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
};

// Update a department
exports.updateDepartment = async (req, res) => {
    try {
        const updatedDepartment = await Department.findByIdAndUpdate(
            req.params.id,
            req.body,
            { new: true }
        );
        res.json(updatedDepartment);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
};

// Delete a department
exports.deleteDepartment = async (req, res) => {
    try {
        await Department.findByIdAndDelete(req.params.id);
        res.json({ message: 'Department deleted' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};
