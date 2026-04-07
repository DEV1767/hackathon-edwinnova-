import Contact from "../models/contact.model.js";

export const createContactMessage = async (req, res) => {
  try {
    const { name, email, subject, message } = req.body;

    if (!name || !email || !subject || !message) {
      return res.status(400).json({
        success: false,
        message: "name, email, subject and message are required",
      });
    }

    const contact = await Contact.create({
      user: req.user.userId,
      name,
      email,
      subject,
      message,
    });

    return res.status(201).json({
      success: true,
      message: "Contact request submitted successfully",
      data: contact,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to submit contact request",
      error: error.message,
    });
  }
};

export const getMyContactMessages = async (req, res) => {
  try {
    const contacts = await Contact.find({ user: req.user.userId })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: contacts.length,
      data: contacts,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to fetch contact requests",
      error: error.message,
    });
  }
};
