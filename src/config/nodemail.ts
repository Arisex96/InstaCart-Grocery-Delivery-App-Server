import {createTransport} from "nodemailer";


const transporter = createTransport({

    host:"smtp-relay.brevo.com",
    port:587,
    secure:false,
    auth:{
        user:process.env.SMTP_USER,
        pass:process.env.SMTP_PASS
    }
})

export const sendEmail = async ({to,subject,text}:{
    to:string;
    subject:string;
    text:string;
})=>{
    await transporter.sendMail({
        from:process.env.SENDER_EMAIL,
        to,
        subject,
        text
    })
}

export default sendEmail;

