const Nodemailer = require("nodemailer");
const { MailtrapTransport } = require("mailtrap");

const TOKEN = process.env.MAILTRAP_TOKEN;

// 1- Create transporter
const transport = Nodemailer.createTransport(
    MailtrapTransport({
        token: TOKEN,
    })
);

const sendEmail = options => {
    // 2- Define email options
    const sender = {
        address: "hello@demomailtrap.co",
        name: "Mailtrap Test",
    };

    // 3- Send email
    return transport.sendMail({
        from: sender,
        to: options.email,
        subject: options.subject,
        text: options.message,
        category: "Password Reset",
    });
};

module.exports = sendEmail;
