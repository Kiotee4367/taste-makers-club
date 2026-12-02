import type { Audience, AutomationType } from "./schema";

/** Merge tags the owner can type into any message. */
export const MERGE_TAGS: { tag: string; meaning: string }[] = [
  { tag: "{{first_name}}", meaning: "Guest's first name" },
  { tag: "{{favorite_dish}}", meaning: "Their favorite dish" },
  { tag: "{{restaurant}}", meaning: "Your restaurant name" },
  { tag: "{{club}}", meaning: "Your club name" },
  { tag: "{{offer}}", meaning: "The offer or reward text" },
  { tag: "{{offer_link}}", meaning: "Link to the guest's personal offer code" },
  { tag: "{{visits_left}}", meaning: "Visits left until the visit reward" },
  { tag: "{{survey_link}}", meaning: "Link to the two-question survey" },
  { tag: "{{review_link}}", meaning: "Link to your Google review page" },
];

/** Where the QR code is placed. Each one gets its own tracked link. */
export const SIGNUP_SOURCES: { key: string; label: string }[] = [
  { key: "table-tent", label: "Table tent" },
  { key: "check-presenter", label: "Check presenter" },
  { key: "host-stand", label: "Host stand" },
  { key: "bar", label: "Bar" },
  { key: "takeout-bag", label: "Takeout bag" },
  { key: "online-ordering", label: "Online ordering page" },
  { key: "website", label: "Website" },
  { key: "sponsored-article", label: "Sponsored article" },
];

export const AUDIENCE_PRESETS: { key: string; label: string; help: string; build: (visitGoal: number) => Audience }[] = [
  { key: "all", label: "All members", help: "Everyone who gave permission", build: () => ({}) },
  { key: "locals", label: "Locals", help: "Members who live nearby", build: () => ({ residency: "local" }) },
  { key: "visitors", label: "Visitors", help: "Members who joined during a trip", build: () => ({ residency: "visitor" }) },
  { key: "new", label: "New members", help: "One visit or fewer", build: () => ({ visitsMax: 1 }) },
  {
    key: "almost",
    label: "One visit away",
    help: "One visit short of the visit reward",
    build: (goal) => ({ visitsMin: goal - 1, visitsMax: goal - 1 }),
  },
  { key: "regulars", label: "Regulars", help: "Reached the visit goal", build: (goal) => ({ visitsMin: goal }) },
  {
    key: "birthday",
    label: "Birthdays this month",
    help: "Members with a birthday this month",
    build: () => ({ birthdayMonth: new Date().getMonth() + 1 }),
  },
];

export const AUTOMATION_INFO: Record<AutomationType, { title: string; when: string; why: string }> = {
  welcome: {
    title: "Welcome message",
    when: "Sent right after a guest joins",
    why: "Deliver the reward while the visit is fresh.",
  },
  return_visit: {
    title: "Visit-three offer",
    when: "Sent when a member's second visit is logged",
    why: "Market to three visits, not one. This backs up the card your manager hands over at the table.",
  },
  birthday: {
    title: "Birthday offer",
    when: "Sent a week or two before the birthday, good for the whole birthday month",
    why: "Measure visits, not opens. Birthday rewards bring guests in.",
  },
  visit_goal: {
    title: "Visit reward",
    when: "Sent when a member reaches your visit goal (the fourth visit by default)",
    why: "Your goal is the fourth visit. Reward it the moment it happens.",
  },
};

export const AUTOMATION_DEFAULTS: Record<
  AutomationType,
  { emailSubject: string; emailBody: string; smsBody: string }
> = {
  welcome: {
    emailSubject: "Welcome to the {{club}}, {{first_name}}!",
    emailBody:
      "Hi {{first_name}},\n\nThank you for joining the {{club}} at {{restaurant}}.\n\nYour welcome reward: {{offer}}.\nShow this code to your server: {{offer_link}}\n\nAs a member you get first word on new dishes, themed dinners and members-only offers.\n\nSee you soon,\n{{restaurant}}",
    smsBody: "{{restaurant}}: Welcome to the {{club}}, {{first_name}}! Your reward: {{offer}}. Show your code: {{offer_link}}",
  },
  return_visit: {
    emailSubject: "Thanks for coming back, {{first_name}}",
    emailBody:
      "Hi {{first_name}},\n\nIt was great to see you again at {{restaurant}}.\n\nNext time, enjoy {{offer}}, on us.\nShow this code to your server: {{offer_link}}\n\nSee you soon,\n{{restaurant}}",
    smsBody: "{{restaurant}}: Great to see you again, {{first_name}}! Next visit, enjoy {{offer}}, on us. Your code: {{offer_link}}",
  },
  birthday: {
    emailSubject: "Happy birthday month, {{first_name}}!",
    emailBody:
      "Hi {{first_name}},\n\nYour birthday is coming up, and we would love to celebrate with you.\n\nEnjoy {{offer}}, good any day during your birthday month.\nShow this code to your server: {{offer_link}}\n\nCheers,\n{{restaurant}}",
    smsBody: "{{restaurant}}: Happy birthday month, {{first_name}}! Enjoy {{offer}} all month. Your code: {{offer_link}}",
  },
  visit_goal: {
    emailSubject: "You earned it, {{first_name}}",
    emailBody:
      "Hi {{first_name}},\n\nYou are officially a regular. Thank you for coming back.\n\nYou earned {{offer}}.\nShow this code to your server: {{offer_link}}\n\nSee you next time,\n{{restaurant}}",
    smsBody: "{{restaurant}}: You earned {{offer}}, {{first_name}}! Thank you for being a regular. Your code: {{offer_link}}",
  },
};

export type CalendarItem = {
  key: string;
  month: number;
  week: number;
  theme: string;
  channel: "email" | "sms" | "social";
  name: string;
  subject?: string;
  body: string;
  offerText?: string;
  audience?: "almost";
};

/** The booklet's four-month content calendar, written as editable drafts. */
export const CONTENT_CALENDAR: { month: number; title: string }[] = [
  { month: 1, title: "Welcome Your Members" },
  { month: 2, title: "Show What Happens Behind the Line" },
  { month: 3, title: "Put the Chef Up Front" },
  { month: 4, title: "Reward the Regulars" },
];

const sign = "\n\nSee you soon,\n{{restaurant}}";

export const CALENDAR_ITEMS: CalendarItem[] = [
  // Month 1
  {
    key: "m1w1-email", month: 1, week: 1, theme: "Introduce the Club", channel: "email",
    name: "Introduce the Club",
    subject: "What your {{club}} membership gets you",
    body: "Hi {{first_name}},\n\nWelcome to the {{club}}. Here is what you get as a member:\n\n- First word on new dishes and themed dinners\n- Members-only offers on our quieter nights\n- A reward when you reach visit number four\n\n[Add one sentence about what makes your restaurant special.]" + sign,
  },
  {
    key: "m1w1-social", month: 1, week: 1, theme: "Introduce the Club", channel: "social",
    name: "Photo of the club card",
    body: "Post a photo of the {{club}} table card with the caption: \"Ask your server how to join.\"",
  },
  {
    key: "m1w2-email", month: 1, week: 2, theme: "Members-Only Offer", channel: "email",
    name: "Slow-night members offer",
    subject: "Members only: [your slowest night] at {{restaurant}}",
    body: "Hi {{first_name}},\n\nThis [night of the week], {{club}} members get {{offer}}.\n\nShow this code to your server: {{offer_link}}" + sign,
    offerText: "[your offer, for example a free appetizer]",
  },
  {
    key: "m1w2-sms", month: 1, week: 2, theme: "Members-Only Offer", channel: "sms",
    name: "Offer day reminder",
    body: "{{restaurant}}: Tonight only for {{club}} members: {{offer}}. Your code: {{offer_link}}",
    offerText: "[your offer, for example a free appetizer]",
  },
  {
    key: "m1w3-email", month: 1, week: 3, theme: "Recipe of the Month", channel: "email",
    name: "Recipe of the month",
    subject: "Make our [signature dish] at home",
    body: "Hi {{first_name}},\n\nThis month we are sharing a home version of our [signature dish].\n\n[Ingredients]\n\n[Steps]\n\nOr skip the dishes and let us cook it for you." + sign,
  },
  {
    key: "m1w3-social", month: 1, week: 3, theme: "Recipe of the Month", channel: "social",
    name: "Chef plating video",
    body: "Post a short video of the chef plating the signature dish from this month's recipe email.",
  },
  {
    key: "m1w4-email", month: 1, week: 4, theme: "Member Spotlight", channel: "email",
    name: "Member spotlight",
    subject: "Meet a fellow Taste Maker",
    body: "Hi {{first_name}},\n\nThis month's spotlight: [member first name], who has been coming in since [year]. Their favorite dish: [dish].\n\n[One or two sentences in their words. Get permission first.]\n\nWhat is your favorite? Reply and tell us." + sign,
  },
  {
    key: "m1w4-social", month: 1, week: 4, theme: "Member Spotlight", channel: "social",
    name: "Member spotlight post",
    body: "Share the same member spotlight (with permission) and invite members to share their favorite dish.",
  },
  // Month 2
  {
    key: "m2w1-email", month: 2, week: 1, theme: "Themed Night Announcement", channel: "email",
    name: "Themed night announcement",
    subject: "Members book first: [themed night] on [date]",
    body: "Hi {{first_name}},\n\nWe are hosting [themed night] on [date]. {{club}} members get to book before anyone else.\n\nThe menu: [menu highlights]\n\nReserve here: [reservation link]" + sign,
  },
  {
    key: "m2w1-social", month: 2, week: 1, theme: "Themed Night Announcement", channel: "social",
    name: "Themed night graphic",
    body: "Post a graphic promoting the themed night two weeks before the date.",
  },
  {
    key: "m2w2-email", month: 2, week: 2, theme: "Behind the Scenes", channel: "email",
    name: "Behind the scenes",
    subject: "A look behind the line at {{restaurant}}",
    body: "Hi {{first_name}},\n\nEver wonder what happens before we open the doors? [Share a look at prep, sourcing or a local supplier. Two or three short paragraphs and a photo.]" + sign,
  },
  {
    key: "m2w2-social", month: 2, week: 2, theme: "Behind the Scenes", channel: "social",
    name: "Kitchen photos",
    body: "Post kitchen photos or a short behind-the-scenes video.",
  },
  {
    key: "m2w3-email", month: 2, week: 3, theme: "Pairing of the Month", channel: "email",
    name: "Pairing of the month",
    subject: "The perfect pairing for our [popular dish]",
    body: "Hi {{first_name}},\n\nThis month's pairing: our [popular dish] with [wine, beer or mocktail].\n\n[One sentence on why they work together.]" + sign,
  },
  {
    key: "m2w3-social", month: 2, week: 3, theme: "Pairing of the Month", channel: "social",
    name: "Pairing photo",
    body: "Post a photo of the dish and its pairing.",
  },
  {
    key: "m2w4-email", month: 2, week: 4, theme: "Member Feedback", channel: "email",
    name: "Two-question survey",
    subject: "Two quick questions about your last visit",
    body: "Hi {{first_name}},\n\nWe want to get better, and you can help. It takes less than a minute:\n\n{{survey_link}}\n\nThank you for being a Taste Maker." + sign,
  },
  {
    key: "m2w4-sms", month: 2, week: 4, theme: "Member Feedback", channel: "sms",
    name: "Honest review invitation",
    body: "{{restaurant}}: We would love your honest review on Google. It helps other diners find us: {{review_link}}",
  },
  // Month 3
  {
    key: "m3w1-email", month: 3, week: 1, theme: "Chef's Special", channel: "email",
    name: "Members-only chef's special",
    subject: "This month, for members only: [dish name]",
    body: "Hi {{first_name}},\n\nOur chef created [dish name] just for {{club}} members this month. Ask your server for the members' special.\n\n[One or two sentences describing the dish.]" + sign,
  },
  {
    key: "m3w1-social", month: 3, week: 1, theme: "Chef's Special", channel: "social",
    name: "Teaser photo",
    body: "Post a teaser photo of the members-only dish.",
  },
  {
    key: "m3w2-email", month: 3, week: 2, theme: "Meet the Chef", channel: "email",
    name: "Meet the chef",
    subject: "Meet the chef behind your favorite dishes",
    body: "Hi {{first_name}},\n\n[Chef's name] has been cooking at {{restaurant}} since [year]. [Share the chef's story and why they cook here, in two or three short paragraphs.]" + sign,
  },
  {
    key: "m3w2-social", month: 3, week: 2, theme: "Meet the Chef", channel: "social",
    name: "Chef portrait",
    body: "Post a chef portrait with a short quote.",
  },
  {
    key: "m3w3-email", month: 3, week: 3, theme: "Story Behind a Favorite Dish", channel: "email",
    name: "Story behind a favorite dish",
    subject: "The story behind our [top seller]",
    body: "Hi {{first_name}},\n\nOur [top seller] has a story. [Share the history or inspiration behind the dish.]" + sign,
  },
  {
    key: "m3w3-social", month: 3, week: 3, theme: "Story Behind a Favorite Dish", channel: "social",
    name: "Dish photo",
    body: "Post a photo of the dish and ask followers for their favorite.",
  },
  {
    key: "m3w4-email", month: 3, week: 4, theme: "Member Testimonials", channel: "email",
    name: "Member testimonials",
    subject: "What Taste Makers are saying",
    body: "Hi {{first_name}},\n\nA few words from fellow members:\n\n\"[Quote]\" [First name]\n\"[Quote]\" [First name]\n\n[Use real quotes only, with each member's permission.]" + sign,
  },
  {
    key: "m3w4-social", month: 3, week: 4, theme: "Member Testimonials", channel: "social",
    name: "Member photo and quote",
    body: "Post a member photo and quote, used with permission.",
  },
  // Month 4
  {
    key: "m4w1-email", month: 4, week: 1, theme: "Loyalty Reward", channel: "email",
    name: "Visit reward announcement",
    subject: "{{first_name}}, you are {{visits_left}} visit(s) from a reward",
    body: "Hi {{first_name}},\n\nEvery visit counts. Reach your visit goal and you earn a reward from us.\n\nVisits to go: {{visits_left}}" + sign,
  },
  {
    key: "m4w1-sms", month: 4, week: 1, theme: "Loyalty Reward", channel: "sms",
    name: "One-visit-away nudge",
    body: "{{restaurant}}: {{first_name}}, you are one visit away from your {{club}} reward. See you this week?",
    audience: "almost",
  },
  {
    key: "m4w2-email", month: 4, week: 2, theme: "Dessert of the Month", channel: "email",
    name: "Dessert of the month",
    subject: "Dessert of the month: [dessert name]",
    body: "Hi {{first_name}},\n\nThis month's dessert: [dessert name]. [Describe it, or share a home recipe.]" + sign,
  },
  {
    key: "m4w2-social", month: 4, week: 2, theme: "Dessert of the Month", channel: "social",
    name: "Dessert close-up",
    body: "Post a close-up photo of the dessert of the month.",
  },
  {
    key: "m4w3-email", month: 4, week: 3, theme: "Local Suppliers", channel: "email",
    name: "Local suppliers",
    subject: "Where your dinner comes from",
    body: "Hi {{first_name}},\n\nWe buy from local farms, ranches and makers. Meet a few of them:\n\n- [Supplier and what they provide]\n- [Supplier and what they provide]" + sign,
  },
  {
    key: "m4w3-social", month: 4, week: 3, theme: "Local Suppliers", channel: "social",
    name: "Supplier spotlight",
    body: "Post a supplier spotlight and tag the supplier.",
  },
  {
    key: "m4w4-email", month: 4, week: 4, theme: "Member Appreciation", channel: "email",
    name: "Member appreciation offer",
    subject: "A thank-you for our Taste Makers",
    body: "Hi {{first_name}},\n\nThank you for being part of the {{club}}. This week, enjoy {{offer}}.\n\nShow this code to your server: {{offer_link}}" + sign,
    offerText: "[your thank-you offer]",
  },
  {
    key: "m4w4-sms", month: 4, week: 4, theme: "Member Appreciation", channel: "sms",
    name: "Last-day reminder",
    body: "{{restaurant}}: Last day for your {{club}} thank-you: {{offer}}. Your code: {{offer_link}}",
    offerText: "[your thank-you offer]",
  },
];

/** "Your First 30 Days" from the booklet. */
export const LAUNCH_CHECKLIST: { id: string; week: number; text: string; href: string }[] = [
  { id: "reward", week: 1, text: "Choose your sign-up reward", href: "/settings" },
  { id: "qr", week: 1, text: "Print table cards with your QR code", href: "/qr-code" },
  { id: "script", week: 1, text: "Train staff on the 10-second ask", href: "/team" },
  { id: "playbook", week: 1, text: "Start the red napkin routine and price your three-visit offers", href: "/playbook" },
  { id: "automations", week: 2, text: "Set up your automated messages: welcome, visit three, fourth visit and birthday", href: "/automations" },
  { id: "offer", week: 3, text: "Send your first members-only offer for your slowest night", href: "/campaigns" },
  { id: "review", week: 4, text: "Review list growth, clicks, redemptions and member revenue", href: "/app" },
];

/** Industry benchmarks quoted in the booklet (Klaviyo, 2026). */
export const BENCHMARKS = {
  emailCampaignClickRate: 1.69,
  smsCampaignClickRate: 5.6,
  emailFlowClickRate: 5.58,
  source: "Klaviyo, 2026 email and SMS marketing benchmarks",
  url: "https://www.klaviyo.com/products/email-marketing/benchmarks",
};

export function staffScript(clubName: string, welcomeReward: string): string {
  return `Would you like to join our ${clubName}? You'll get ${welcomeReward}, plus first word on specials and themed dinners.`;
}

/** Jon Taffer's red napkin method, as described in the booklet (Vaynerchuk, 2017). */
export const PLAYBOOK = {
  sourceLabel: "Vaynerchuk, G. (2017). The three best restaurant tips for customer retention, with Jon Taffer",
  sourceUrl: "https://garyvaynerchuk.com/three-best-restaurant-tips-customer-retention/",
  odds: [
    { after: "After one visit", chance: "about 40%", of: "chance of a second visit" },
    { after: "After two visits", chance: "about 42%", of: "chance of a third visit" },
    { after: "After three visits", chance: "better than 70%", of: "chance of a fourth visit" },
  ],
  floorSteps: [
    { title: "Mark first-timers with a red napkin", text: "First-time guests get a red napkin while everyone else gets white, so servers, managers and the kitchen know who needs extra attention." },
    { title: "Bring them in with something free", text: "Lead with a free item, not a discount. Guests get hooked on discounts. A free item brings them back without training them to wait for the next deal." },
    { title: "Send the manager to the table", text: "The manager stops by, asks how the meal was, and makes the guest feel known." },
    { title: "Earn visit two before they leave", text: "The manager writes an offer on the back of a business card. Invite the table to join your club before the check arrives." },
    { title: "Earn visit three the same way", text: "On visit two, the manager hands over a card for another free item. The app backs it up with a text or email." },
  ],
};
