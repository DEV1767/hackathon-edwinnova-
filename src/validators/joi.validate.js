
import Joi from "joi";


//register done(updated-one)
export const registerValidate = Joi.object({
    phonenumber: Joi.string()
        .pattern(/^[0-9]{10}$/)
        .required()
        .messages({
            "string.pattern.base": "Phone number must be exactly 10 digits.",
            "any.required": "Phone number is required.",
        }),

    name: Joi.string()
        .min(3)
        .trim()
        .required()
        .messages({
            "string.min": "Name must be at least 3 characters.",
            "any.required": "Name is required.",
        }),

    role: Joi.string()
        .valid("Fisherman", "Resturant", "Hotel", "Others", "Shop","Admin")
        .required()
        .messages({
            "any.only": "Role must be Seller, Resturant, Hotel or Others.",
            "any.required": "Role is required.",
        }),

});



//login done(updated-one)
export const loginValidate = Joi.object({
    phonenumber: Joi.string()
        .pattern(/^[0-9]{10}$/)
        .required()
        .messages({
            "string.pattern.base": "Phone number must be exactly 10 digits.",
            "any.required": "Phone number is required.",
        }),
});


//Verify(updated-one)
export const verifyValidate = Joi.object({
    phonenumber: Joi.string()
        .pattern(/^[0-9]{10}$/)
        .required()
        .messages({
            "string.pattern.base": "Phone number must be exactly 10 digits.",
            "any.required": "Phone number is required.",
        }),

    otp: Joi.string()
        .length(6)
        .required()
        .messages({
            "string.length": "OTP must be 4 digits.",
            "any.required": "OTP is required.",
        }),
});



export const updateShopValidate = Joi.object({
    mandiName: Joi.string().min(3).max(100).trim(),
    coordinates: Joi.array().items(Joi.number()).length(2),
    address: Joi.string().max(200),
    contactNumber: Joi.string().pattern(/^[0-9]{10}$/),
    operatingHours: Joi.string().pattern(/^\d{2}:\d{2}-\d{2}:\d{2}$/),
}).min(1).messages({
    "object.min": "Provide at least one field to update.",
});

//updateduservalidation (updated-one)
export const updateUserValidate = Joi.object({
    name: Joi.string().min(2).max(50),

    location: Joi.object({
        lat: Joi.number().required(),
        lng: Joi.number().required(),
    })
});


export const createShopValidate = Joi.object({
    mandiName: Joi.string().min(3).max(100).required(),
    coordinates: Joi.array()
        .items(Joi.number().required())
        .length(2)
        .required(),
    address: Joi.string().optional(),
    contactNumber: Joi.string()
        .pattern(/^[0-9]{10}/)
        .required(),
    operatingHours: Joi.string().optional(),
});


//listing done(updated one)
export const Listingvalidate = Joi.object({
    fishName: Joi.string()
        .min(3)
        .max(30)
        .trim()
        .required(),

    quantity: Joi.number()
        .min(1)
        .required(),

    pricePerKg: Joi.number()
        .min(1)
        .required(),

    freshnessStatus: Joi.string()
        .valid("Fresh", "Medium", "Old")
        .required(),

    image: Joi.string()
        .uri()
        .optional(),

    description: Joi.string()
        .max(300)
        .trim()
        .optional(),

    location: Joi.object({
        type: Joi.string().valid("Point").default("Point"),
        coordinates: Joi.array()
            .items(Joi.number())
            .length(2)
            .required(),
    }).required(),
});

//updated done(updated one)
export const UpdateListingValidate = Joi.object({
    fishName: Joi.string()
        .min(3)
        .max(30)
        .trim(),

    quantity: Joi.number()
        .min(0),

    pricePerKg: Joi.number()
        .min(1),

    freshnessStatus: Joi.string()
        .valid("Fresh", "Medium", "Old"),

    image: Joi.string()
        .uri(),

    description: Joi.string()
        .max(300)
        .trim(),

    location: Joi.object({
        type: Joi.string().valid("Point").default("Point"),
        coordinates: Joi.array()
            .items(Joi.number())
            .length(2),
    }),
})
    .min(1);


//deliveryBoy (not updated some documents  is pending....... )
export const deliveryBoyValidationSchema = Joi.object({
    name: Joi.string().trim().min(3).max(50).required(),

    phone: Joi.string()
        .pattern(/^[0-9]{10}$/)
        .required(),

    email: Joi.string().email().optional(),

    //  profilePhoto: Joi.string().uri().optional(),

    vehicleType: Joi.string()
        .valid("bike", "van", "refrigerated_truck")
        .required(),

    vehicleNumber: Joi.string().required(),

    licenseNumber: Joi.string().required(),

    // documents: Joi.object({
    //     licensePhoto: Joi.string().uri().required(),
    //    rcPhoto: Joi.string().uri().required(),
    //     aadhaarPhoto: Joi.string().uri().required(),
    // }).required(),

    // currentLocation: Joi.object({
    //     type: Joi.string().valid("Point").default("Point"),
    //     coordinates: Joi.array()
    //         .items(Joi.number())
    //         .length(2)
    //         .required(), 
    // }).required(),

    bankAccount: Joi.object({
        accountNumber: Joi.string().optional(),
        ifscCode: Joi.string().optional(),
        accountHolderName: Joi.string().optional(),
    }).optional(),
});