import nodemailer from "nodemailer"

const transporter = nodemailer.createTransport({
    service: "gamil",
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
        user: process.env.APP_EMAIL,
        pass: process.env.APP_EMAIL_PASSWORD
    },
    family: 4
})

transporter.verify((error, success) => {
    if (error) {
        console.error(' SMTP Connection Error:', error);
    } else {
        console.log(' SMTP Server is ready to send emails');
    }
});

export default transporter;