// The sign-in page standard (library ui/white-label-ui-kit 1.32.0, public/sign-in-shell.mjs copied unchanged; the header and footer after sign-in too).
// Welcome words follow the Showroom catalogue entry for TripDesk.
export const VERSION = '1.0.0';
export const SHELL = {
  appName: 'TripDesk', logoSrc: '/icon-192.png', homeHref: '/',
  headerLinks: [{ label: 'Help', href: '/help.html' }],
  description: 'Use your work email address and the password your controller set up for you.',
  welcome: {
    value: 'Request, approve, assign and complete trips.',
    lead: 'Requesters book trips, a controller approves and assigns them, and drivers start and finish them.',
    features: [
      { icon: 'map', title: 'Request in a minute', text: 'Choose where from, where to, the vehicle and how many passengers, or parts to move.' },
      { icon: 'check', title: 'Approval to assignment', text: 'One approval step by default; a second step is a setting.' },
      { icon: 'truck', title: 'Driver view', text: 'Start and complete each trip with a clear next action.' },
      { icon: 'chart', title: 'Reports', text: 'Trips by status, site and driver for supervisors and the controller.' },
    ],
    audience: 'Mines, plants and fleets that move people and parts.',
  },
  footer: { owner: 'TripDesk', privacyHref: '/privacy.html', helpHref: '/help.html', version: VERSION },
};
