export async function createMailer(env) {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM, INQUIRY_TO } = env;
  if (!SMTP_HOST && !SMTP_USER && !SMTP_PASS && !SMTP_FROM && !INQUIRY_TO) {
    if (env.NODE_ENV === 'production') throw new Error('Production requires SMTP configuration.');
    return null;
  }
  const port = Number(env.SMTP_PORT ?? 587);
  if (!SMTP_HOST || !SMTP_FROM || !INQUIRY_TO || Boolean(SMTP_USER) !== Boolean(SMTP_PASS) ||
      !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Configure SMTP_HOST, SMTP_PORT, SMTP_FROM, INQUIRY_TO and both SMTP credentials if required.');
  }
  const { default: nodemailer } = await import('nodemailer');
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
    tls: env.SMTP_SERVER_NAME ? { servername: env.SMTP_SERVER_NAME } : undefined,
    connectionTimeout: 12000,
    greetingTimeout: 10000,
    socketTimeout: 25000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  return async (id, inquiry) => {
    const { contact, items } = inquiry;
    const result = await transport.sendMail({
      from: SMTP_FROM,
      to: INQUIRY_TO,
      replyTo: { name: contact.name, address: contact.email },
      subject: 'Dongyue website inquiry ' + id,
      text: [
        'Inquiry reference: ' + id, 'Name: ' + contact.name, 'Email: ' + contact.email,
        'Company: ' + contact.company, 'Phone: ' + (contact.phone || '—'),
        '', 'Requested products',
        ...items.map(({ product, quantity }) =>
          '- ' + product.name + ' | ' + product.makes.join(', ') + ' | OEM ' +
          product.references.join(', ') + ' | Quantity ' + quantity),
        '', 'Message:', contact.message || '—',
      ].join('\n'),
    });
    if (!result.accepted?.length) throw new Error('SMTP accepted no recipients.');
  };
}

export function scheduleMail(quotes, send, report = console.error) {
  if (!send) return async () => {};
  let active;
  const deliver = async () => {
    const job = quotes.takeInquiry();
    if (!job) return;
    let sent = false;
    try {
      await send(job.id, JSON.parse(job.payload));
      sent = true;
    } catch (error) {
      report('SMTP delivery failed for ' + job.id + ' (' + (error.code ?? 'delivery_error') + ')');
    }
    quotes.completeInquiry(job, sent);
  };
  const tick = () => {
    if (active) return;
    active = deliver().catch(() => report('Could not process the inquiry queue.')).finally(() => { active = null; });
  };
  const timer = setInterval(tick, 2500);
  timer.unref();
  tick();
  return async () => {
    clearInterval(timer);
    await active;
  };
}
