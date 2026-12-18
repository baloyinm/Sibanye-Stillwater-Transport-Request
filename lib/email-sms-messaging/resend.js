// Generated from integrations/email-sms-messaging/src/resend.ts with node:module stripTypeScriptTypes mode "transform" (constructor parameter properties block the library plain build). Do not edit here.
const RESEND_ENDPOINT = "https://api.resend.com/emails";
export class ResendEmailSender {
    apiKey;
    from;
    fetchImpl;
    name = "resend";
    constructor(apiKey, from, fetchImpl = fetch){
        this.apiKey = apiKey;
        this.from = from;
        this.fetchImpl = fetchImpl;
    }
    async send(message) {
        const body = {
            from: this.from,
            to: Array.isArray(message.to) ? message.to : [
                message.to
            ],
            subject: message.subject,
            text: message.text,
            html: message.html,
            reply_to: message.replyTo,
            ...message.headers && Object.keys(message.headers).length ? {
                headers: message.headers
            } : {},
            attachments: message.attachments?.map((a)=>({
                    filename: a.filename,
                    content: a.content,
                    content_type: a.contentType
                }))
        };
        try {
            const response = await this.fetchImpl(RESEND_ENDPOINT, {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${this.apiKey}`,
                    "Content-Type": "application/json",
                    ...message.idempotencyKey ? {
                        "Idempotency-Key": message.idempotencyKey.slice(0, 256)
                    } : {}
                },
                body: JSON.stringify(body)
            });
            const payload = await response.json().catch(()=>({}));
            if (!response.ok) {
                return {
                    status: "failed",
                    error: `Resend ${response.status}: ${payload.message ?? payload.name ?? "unknown error"}`
                };
            }
            return {
                status: "sent",
                providerId: payload.id
            };
        } catch (error) {
            return {
                status: "failed",
                error: error instanceof Error ? error.message : String(error)
            };
        }
    }
}
