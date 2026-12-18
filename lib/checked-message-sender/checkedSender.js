// Generated from integrations/checked-message-sender/checkedSender.ts (node:module stripTypeScriptTypes, imports pointed at this repo's pinned lib copies). Do not edit here.
import { assertMessageOk, checkBundle, renderBundle,                                              } from "../message-channels-kit/index.js";
import { assertCommsConfig, guardEmailSender,                       } from "../email-sms-messaging/delivery-mode.js";
                                                                                    

/**
 * One call per message type: BUILD the message once (email/message-channels-kit), CHECK it, and only then let the
 * delivery mode (integrations/email-sms-messaging) decide where it goes. A message that fails the check never reaches
 * the sender; the default mode is `redirect` (test inbox only), and with no test inbox set the message is blocked,
 * never sent to the real person. `live` is refused outside production. Nothing in the app switches it on: only the
 * owner's settings can.
 */
                                                               
                                                                          
                             
             
                     
                                                                               
                  
 
                                    
                   
           
                                                                                                 
                     
                 
                  
                                                                         
                       
                                                                                                                                                                      
                                 
 

export function checkedSender(d                   ) {
  assertCommsConfig(d.env, ["email"]); // a bad mode or a missing setting stops at start-up, not at the first send
  const guarded = guardEmailSender(d.inner, { env: d.env, outbox: d.outbox, now: d.now });
  const channels = d.channels ?? (["email"]             );

  /** Build, check and send one message to each person. A person with no e-mail address is skipped and said so. */
  async function send(build                        , people                   )                        {
    const out               = [];
    for (const p of people) {
      if (!p.email) { out.push({ to: p.name, status: "blocked", reason: "No e-mail address on file." }); continue; }
      const bundle = renderBundle(d.org, build(p), channels);
      if (d.onProblem === "refuse") {
        const problems = checkBundle(d.org, bundle).filter((i) => i.severity === "PROBLEM");
        if (problems.length) { out.push({ to: p.email, status: "refused", reason: problems.map((i) => `${i.code}: ${i.why}`).join("; ") }); continue; }
      } else assertMessageOk(d.org, bundle);
      const e = bundle.email ;
      const r = await guarded.send({ to: p.email, subject: e.subject, html: e.html, text: e.text, replyTo: e.replyTo, headers: e.headers });
      out.push({ to: p.email, status: r.status === "not_configured" ? "blocked" : r.status, ...(r.status === "not_configured" ? { reason: "Not sent: no test inbox is set (default mode is redirect)." } : {}) });
    }
    return out;
  }
  return { send };
}
                                                             
