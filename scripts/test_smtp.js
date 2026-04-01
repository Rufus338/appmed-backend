/* Simple SMTP test using nodemailer and .env
   Usage:
     npm install nodemailer dotenv
     node scripts/test_smtp.js
   If you want to send the test to a different address, set SMTP_TEST_TO in your env.
*/
const nodemailer = require('nodemailer');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

(async () => {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT) || 465;
  const secure = port === 465;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || user;
  const to = process.env.SMTP_TEST_TO || user;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    tls: { rejectUnauthorized: false }
  });

  try {
    console.log('Verifying SMTP connection to', host + ':' + port, 'secure=', secure);
    await transporter.verify();
    console.log('SMTP verified — ready to send.');
    const info = await transporter.sendMail({
      from,
      to,
      subject: 'Mediqora SMTP test',
      text: 'SMTP test from Mediqora repo'
    });
    console.log('Test email sent:', info.messageId || info.response);
  } catch (err) {
    console.error('SMTP test failed — full error below:');
    console.error(err);
    process.exitCode = 1;
  }
})();