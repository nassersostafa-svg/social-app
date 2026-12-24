import { EventEmitter } from 'node:events';
import type Mail from 'nodemailer/lib/mailer';
import { sendEmail } from '../email/send.email';
import { verifyEmail } from '../email/verify.template';

export const emailEvent = new EventEmitter();

/** SMTP is optional: without credentials codes are logged instead of emailed. */
export const mailConfigured = (): boolean =>
  Boolean(process.env.EMAIL && process.env.EMAIL_PASSWORD);

interface IEmail extends Mail.Options {
  otp: number;
}

const deliver = async (data: IEmail, subject: string, title: string) => {
  if (!mailConfigured()) {
    console.log(`[mail] SMTP not configured. ${subject} code for ${data.to}: ${data.otp}`);
    return;
  }
  try {
    data.subject = subject;
    data.html = verifyEmail({ otp: data.otp, title });
    await sendEmail(data);
  } catch (error) {
    console.log(`fail to send email`, error);
  }
};

emailEvent.on('confirmEmail', (data: IEmail) => {
  void deliver(data, 'Confirm-Email', 'Email Confirmation');
});

emailEvent.on('resetPassword', (data: IEmail) => {
  void deliver(data, 'Reset-Password', 'Reset Password');
});
