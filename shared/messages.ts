export interface BilingualMessage {
  code: string;
  en: string;
  te: string;
}

export const MESSAGES: Record<string, BilingualMessage> = {
  NAME_REQUIRED: {
    code: 'NAME_REQUIRED',
    en: 'Please enter a valid full name (at least 2 characters).',
    te: 'దయచేసి చెల్లుబాటు అయ్యే పూర్తి పేరును నమోదు చేయండి (కనీసం 2 అక్షరాలు).',
  },
  EMAIL_INVALID: {
    code: 'EMAIL_INVALID',
    en: 'Please enter a valid email address.',
    te: 'దయచేసి చెల్లుబాటు అయ్యే ఇమెయిల్ చిరునామాను నమోదు చేయండి.',
  },
  PHONE_INVALID: {
    code: 'PHONE_INVALID',
    en: 'Please enter a valid 10-digit mobile number.',
    te: 'దయచేసి చెల్లుబాటు అయ్యే 10 అంకెల మొబైల్ నంబర్‌ను నమోదు చేయండి.',
  },
  IDENTIFIER_REQUIRED: {
    code: 'IDENTIFIER_REQUIRED',
    en: 'Enter your registered email address or 10-digit phone number.',
    te: 'మీ నమోదైన ఇమెయిల్ చిరునామా లేదా 10 అంకెల ఫోన్ నంబర్‌ను నమోదు చేయండి.',
  },
  PASSWORD_TOO_SHORT: {
    code: 'PASSWORD_TOO_SHORT',
    en: 'Password must be at least 8 characters long.',
    te: 'పాస్‌వర్డ్ కనీసం 8 అక్షరాల పొడవు ఉండాలి.',
  },
  PASSWORD_MISMATCH: {
    code: 'PASSWORD_MISMATCH',
    en: 'Passwords do not match.',
    te: 'పాస్‌వర్డ్‌లు సరిపోలడం లేదు.',
  },
  INVALID_CREDENTIALS: {
    code: 'INVALID_CREDENTIALS',
    en: 'Invalid email/phone or password. Please check and try again.',
    te: 'ఇమెయిల్/ఫోన్ లేదా పాస్‌వర్డ్ తప్పుగా ఉంది. దయచేసి మళ్లీ ప్రయత్నించండి.',
  },
  ACCOUNT_NEEDS_ACTIVATION: {
    code: 'ACCOUNT_NEEDS_ACTIVATION',
    en: 'This sample account needs a password before first sign-in. Use "Activate Sample Account" below.',
    te: 'ఈ నమూనా ఖాతాకు మొదటి లాగిన్ ముందు పాస్‌వర్డ్ సెట్ చేయాలి. దిగువ "నమూనా ఖాతాను సక్రియం చేయండి" ఉపయోగించండి.',
  },
  IN_PERSON_SELF_REGISTER_BLOCKED: {
    code: 'IN_PERSON_SELF_REGISTER_BLOCKED',
    en: 'In-person students cannot self-register online. Please contact SSR Technologies campus administration to be enrolled.',
    te: 'ప్రత్యక్ష (ఇన్-పర్సన్) విద్యార్థులు ఆన్‌లైన్‌లో స్వయంగా నమోదు చేసుకోలేరు. దయచేసి SSR టెక్నాలజీస్ క్యాంపస్ అడ్మిన్‌ను సంప్రదించండి.',
  },
  DUPLICATE_CONTACT: {
    code: 'DUPLICATE_CONTACT',
    en: 'An account with this email address or phone number already exists.',
    te: 'ఈ ఇమెయిల్ చిరునామా లేదా ఫోన్ నంబర్‌తో ఖాతా ఇప్పటికే ఉంది.',
  },
  UNAUTHORIZED: {
    code: 'UNAUTHORIZED',
    en: 'Your session has expired or you are not signed in. Please sign in to continue.',
    te: 'మీ సెషన్ గడువు ముగిసింది లేదా మీరు లాగిన్ చేయలేదు. కొనసాగడానికి దయచేసి లాగిన్ చేయండి.',
  },
  ADMIN_ONLY: {
    code: 'ADMIN_ONLY',
    en: 'Access denied. Administrator privileges are required for this action.',
    te: 'అనుమతి నిరాకరించబడింది. ఈ చర్యకు అడ్మిన్ అధికారాలు అవసరం.',
  },
  STUDENT_ONLY: {
    code: 'STUDENT_ONLY',
    en: 'Please sign in with a student account to access the student portal.',
    te: 'విద్యార్థి పోర్టల్ కోసం దయచేసి విద్యార్థి ఖాతాతో లాగిన్ చేయండి.',
  },
  ADMIN_ALREADY_CONFIGURED: {
    code: 'ADMIN_ALREADY_CONFIGURED',
    en: 'Administrator credentials are already configured. Please sign in normally.',
    te: 'అడ్మిన్ పాస్‌వర్డ్ ఇప్పటికే సెట్ చేయబడింది. దయచేసి సాధారణంగా లాగిన్ చేయండి.',
  },
  ADMIN_NOT_CONFIGURED: {
    code: 'ADMIN_NOT_CONFIGURED',
    en: 'Administrator password has not been set yet. Complete the first-run setup first.',
    te: 'అడ్మిన్ పాస్‌వర్డ్ ఇంకా సెట్ చేయబడలేదు. ముందుగా ప్రారంభ సెటప్ పూర్తి చేయండి.',
  },
  COURSE_NOT_FOUND: {
    code: 'COURSE_NOT_FOUND',
    en: 'The requested course could not be found.',
    te: 'మీరు కోరిన కోర్సు కనుగొనబడలేదు.',
  },
  STUDENT_NOT_FOUND: {
    code: 'STUDENT_NOT_FOUND',
    en: 'The requested student record was not found.',
    te: 'విద్యార్థి రికార్డు కనుగొనబడలేదు.',
  },
  MEMBER_NOT_FOUND: {
    code: 'MEMBER_NOT_FOUND',
    en: 'The requested membership record was not found.',
    te: 'సభ్యత్వ రికార్డు కనుగొనబడలేదు.',
  },
  ALREADY_ENROLLED: {
    code: 'ALREADY_ENROLLED',
    en: 'You are already enrolled in this course.',
    te: 'మీరు ఇప్పటికే ఈ కోర్సులో నమోదు చేసుకున్నారు.',
  },
  ALREADY_MEMBER: {
    code: 'ALREADY_MEMBER',
    en: 'This student already holds an active SSR Technologies membership card.',
    te: 'ఈ విద్యార్థికి ఇప్పటికే SSR టెక్నాలజీస్ సభ్యత్వ కార్డ్ ఉంది.',
  },
  INSUFFICIENT_HOURS: {
    code: 'INSUFFICIENT_HOURS',
    en: 'Not enough remaining membership hours for this session.',
    te: 'ఈ సెషన్ కోసం తగినంత మిగిలిన సభ్యత్వ గంటలు లేవు.',
  },
  INVALID_COURSE_DATA: {
    code: 'INVALID_COURSE_DATA',
    en: 'Please provide a valid course name, description, duration, non-negative fee, and mode.',
    te: 'దయచేసి చెల్లుబాటు అయ్యే కోర్సు పేరు, వివరణ, వ్యవధి, ఫీజు మరియు విధానాన్ని నమోదు చేయండి.',
  },
  INVALID_HOURS: {
    code: 'INVALID_HOURS',
    en: 'Remaining hours must be a valid number between 0 and 500.',
    te: 'మిగిలిన గంటలు 0 నుండి 500 మధ్య చెల్లుబాటు అయ్యే సంఖ్య అయి ఉండాలి.',
  },
  INVALID_PAYMENT_STATUS: {
    code: 'INVALID_PAYMENT_STATUS',
    en: 'Payment status must be Paid, Pending, or Refunded.',
    te: 'చెల్లింపు స్థితి చెల్లించబడింది, పెండింగ్ లేదా రీఫండ్ అయి ఉండాలి.',
  },
  INVALID_STUDENT_TYPE: {
    code: 'INVALID_STUDENT_TYPE',
    en: 'Student type must be Online or In-person.',
    te: 'విద్యార్థి రకం ఆన్‌లైన్ లేదా ప్రత్యక్షం (ఇన్-పర్సన్) అయి ఉండాలి.',
  },
  INVALID_DATE: {
    code: 'INVALID_DATE',
    en: 'Please enter a valid date in YYYY-MM-DD format.',
    te: 'దయచేసి YYYY-MM-DD ఫార్మాట్‌లో చెల్లుబాటు అయ్యే తేదీని నమోదు చేయండి.',
  },
  NETWORK_ERROR: {
    code: 'NETWORK_ERROR',
    en: 'Unable to reach the server. Please check your connection and try again.',
    te: 'సర్వర్‌తో కనెక్ట్ కాలేకపోయాము. దయచేసి మీ ఇంటర్నెట్ తనిఖీ చేసి మళ్లీ ప్రయత్నించండి.',
  },
  SERVER_ERROR: {
    code: 'SERVER_ERROR',
    en: 'An unexpected error occurred. Please try again in a moment.',
    te: 'అనుకోని లోపం సంభవించింది. దయచేసి కొద్దిసేపటి తర్వాత మళ్లీ ప్రయత్నించండి.',
  },
};

export function getBilingualMessage(code: string): BilingualMessage {
  return MESSAGES[code] ?? MESSAGES.SERVER_ERROR;
}
