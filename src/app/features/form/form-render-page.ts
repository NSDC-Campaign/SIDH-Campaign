import { Component, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { PublicFormService } from '../../core/services/public-form.service';
import { PrivacyNoticeService, RenderedNotice } from '../../core/services/privacy-notice.service';
import { FormTokenInfo } from '../../core/models/form.models';
import { StepsSnapshot, applyLanguage, applyStaticAttributes, applyTextTokens, availableLanguages, prefill, serialize, validate, wireSteps, wireVisibility } from './form-engine';

/**
 * Translations for the app chrome around the form (buttons, headings) — these
 * live in the Angular template, not the server HTML, so the data-i18n engine
 * doesn't reach them. Keyed by language, then by string id; falls back to English.
 */
const UI_STRINGS: Record<string, Record<string, string>> = {
  en: { submit: 'Submit', submitting: 'Submitting…', step: 'Step', of: 'of', ended: 'This will be recorded as', optOutLink: 'Do not contact me again', optOutAsk: 'Do you want this programme to stop sending you messages and calling you?', optOutYes: 'Yes, stop contacting me', optOutCancel: 'Cancel', optOutDone: 'Done. This programme will not contact you again.', optOutFail: 'We could not record your request. Please try again.', consentLine: 'I have read how my answers will be used (privacy notice) and I agree.', consentLineAgent: 'I have told the candidate how their answers will be used, and they agree.', consentNeeded: 'Please tick the box to agree before you submit.' },
  hi: { submit: 'जमा करें', submitting: 'सबमिट हो रहा है…', step: 'चरण', of: '/', ended: 'इसे इस रूप में दर्ज किया जाएगा:', optOutLink: 'मुझसे दोबारा संपर्क न करें', optOutAsk: 'क्या आप चाहते हैं कि यह कार्यक्रम आपको संदेश भेजना और कॉल करना बंद कर दे?', optOutYes: 'हाँ, संपर्क करना बंद करें', optOutCancel: 'रद्द करें', optOutDone: 'ठीक है। यह कार्यक्रम आपसे दोबारा संपर्क नहीं करेगा।', optOutFail: 'आपका अनुरोध दर्ज नहीं हो सका। कृपया फिर से प्रयास करें।', consentLine: 'मैंने पढ़ लिया है कि मेरे उत्तरों का उपयोग कैसे होगा (गोपनीयता सूचना) और मैं सहमत हूँ।', consentLineAgent: 'मैंने उम्मीदवार को बता दिया है कि उनके उत्तरों का उपयोग कैसे होगा, और वे सहमत हैं।', consentNeeded: 'जमा करने से पहले सहमति के लिए बॉक्स चुनें।' },
  mr: { submit: 'सबमिट करा', submitting: 'सबमिट होत आहे…', step: 'टप्पा', of: '/', ended: 'हे असे नोंदवले जाईल:', optOutLink: 'माझ्याशी पुन्हा संपर्क करू नका', optOutAsk: 'हा कार्यक्रम तुम्हाला संदेश पाठवणे आणि कॉल करणे थांबवावे असे तुम्हाला वाटते का?', optOutYes: 'होय, संपर्क करणे थांबवा', optOutCancel: 'रद्द करा', optOutDone: 'ठीक आहे. हा कार्यक्रम तुमच्याशी पुन्हा संपर्क करणार नाही.', optOutFail: 'तुमची विनंती नोंदवता आली नाही. कृपया पुन्हा प्रयत्न करा.', consentLine: 'माझी उत्तरे कशी वापरली जातील हे मी वाचले आहे (गोपनीयता सूचना) आणि मी सहमत आहे.', consentLineAgent: 'उमेदवाराची उत्तरे कशी वापरली जातील हे मी त्यांना सांगितले आहे, आणि ते सहमत आहेत.', consentNeeded: 'सबमिट करण्यापूर्वी संमतीसाठी चौकटीवर खूण करा.' },
  pa: { submit: 'ਜਮ੍ਹਾਂ ਕਰੋ', submitting: 'ਜਮ੍ਹਾਂ ਕੀਤਾ ਜਾ ਰਿਹਾ ਹੈ…', step: 'ਪੜਾਅ', of: '/', ended: 'ਇਸਨੂੰ ਇਸ ਤਰ੍ਹਾਂ ਦਰਜ ਕੀਤਾ ਜਾਵੇਗਾ:', optOutLink: 'ਮੇਰੇ ਨਾਲ ਦੁਬਾਰਾ ਸੰਪਰਕ ਨਾ ਕਰੋ', optOutAsk: 'ਕੀ ਤੁਸੀਂ ਚਾਹੁੰਦੇ ਹੋ ਕਿ ਇਹ ਪ੍ਰੋਗਰਾਮ ਤੁਹਾਨੂੰ ਸੁਨੇਹੇ ਭੇਜਣਾ ਅਤੇ ਕਾਲ ਕਰਨਾ ਬੰਦ ਕਰ ਦੇਵੇ?', optOutYes: 'ਹਾਂ, ਸੰਪਰਕ ਕਰਨਾ ਬੰਦ ਕਰੋ', optOutCancel: 'ਰੱਦ ਕਰੋ', optOutDone: 'ਠੀਕ ਹੈ। ਇਹ ਪ੍ਰੋਗਰਾਮ ਤੁਹਾਡੇ ਨਾਲ ਦੁਬਾਰਾ ਸੰਪਰਕ ਨਹੀਂ ਕਰੇਗਾ।', optOutFail: 'ਤੁਹਾਡੀ ਬੇਨਤੀ ਦਰਜ ਨਹੀਂ ਹੋ ਸਕੀ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।', consentLine: 'ਮੈਂ ਪੜ੍ਹ ਲਿਆ ਹੈ ਕਿ ਮੇਰੇ ਜਵਾਬਾਂ ਦੀ ਵਰਤੋਂ ਕਿਵੇਂ ਹੋਵੇਗੀ (ਗੋਪਨੀਯਤਾ ਨੋਟਿਸ) ਅਤੇ ਮੈਂ ਸਹਿਮਤ ਹਾਂ।', consentLineAgent: 'ਮੈਂ ਉਮੀਦਵਾਰ ਨੂੰ ਦੱਸ ਦਿੱਤਾ ਹੈ ਕਿ ਉਨ੍ਹਾਂ ਦੇ ਜਵਾਬਾਂ ਦੀ ਵਰਤੋਂ ਕਿਵੇਂ ਹੋਵੇਗੀ, ਅਤੇ ਉਹ ਸਹਿਮਤ ਹਨ।', consentNeeded: 'ਜਮ੍ਹਾਂ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਸਹਿਮਤੀ ਲਈ ਡੱਬੇ ਨੂੰ ਚੁਣੋ।' },
  bn: { submit: 'জমা দিন', submitting: 'জমা দেওয়া হচ্ছে…', step: 'ধাপ', of: '/', ended: 'এটি এভাবে নথিভুক্ত হবে:', optOutLink: 'আমার সঙ্গে আর যোগাযোগ করবেন না', optOutAsk: 'আপনি কি চান যে এই কর্মসূচি আপনাকে বার্তা পাঠানো এবং কল করা বন্ধ করুক?', optOutYes: 'হ্যাঁ, যোগাযোগ বন্ধ করুন', optOutCancel: 'বাতিল করুন', optOutDone: 'ঠিক আছে। এই কর্মসূচি আপনার সঙ্গে আর যোগাযোগ করবে না।', optOutFail: 'আপনার অনুরোধ নথিভুক্ত করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।', consentLine: 'আমার উত্তরগুলি কীভাবে ব্যবহার করা হবে তা আমি পড়েছি (গোপনীয়তা বিজ্ঞপ্তি) এবং আমি সম্মত।', consentLineAgent: 'প্রার্থীকে আমি জানিয়েছি তাঁর উত্তরগুলি কীভাবে ব্যবহার করা হবে, এবং তিনি সম্মত।', consentNeeded: 'জমা দেওয়ার আগে সম্মতির জন্য বাক্সে টিক দিন।' },
  gu: { submit: 'સબમિટ કરો', submitting: 'સબમિટ થઈ રહ્યું છે…', step: 'પગલું', of: '/', ended: 'આ આ રીતે નોંધાશે:', optOutLink: 'મારો ફરી સંપર્ક કરશો નહીં', optOutAsk: 'શું તમે ઇચ્છો છો કે આ કાર્યક્રમ તમને સંદેશા મોકલવાનું અને કૉલ કરવાનું બંધ કરે?', optOutYes: 'હા, સંપર્ક કરવાનું બંધ કરો', optOutCancel: 'રદ કરો', optOutDone: 'બરાબર. આ કાર્યક્રમ તમારો ફરી સંપર્ક કરશે નહીં.', optOutFail: 'તમારી વિનંતી નોંધી શકાઈ નથી. કૃપા કરીને ફરી પ્રયાસ કરો.', consentLine: 'મારા જવાબોનો ઉપયોગ કેવી રીતે થશે તે મેં વાંચ્યું છે (ગોપનીયતા સૂચના) અને હું સંમત છું.', consentLineAgent: 'મેં ઉમેદવારને જણાવ્યું છે કે તેમના જવાબોનો ઉપયોગ કેવી રીતે થશે, અને તેઓ સંમત છે.', consentNeeded: 'સબમિટ કરતા પહેલાં સંમતિ માટે બૉક્સ પર ટિક કરો.' },
  or: { submit: 'ଦାଖଲ କରନ୍ତୁ', submitting: 'ଦାଖଲ ହେଉଛି…', step: 'ପର୍ଯ୍ୟାୟ', of: '/', ended: 'ଏହା ଏପରି ଭାବେ ଲିପିବଦ୍ଧ ହେବ:', optOutLink: 'ମୋ ସହ ଆଉ ଯୋଗାଯୋଗ କରନ୍ତୁ ନାହିଁ', optOutAsk: 'ଆପଣ କଣ ଚାହାଁନ୍ତି ଯେ ଏହି କାର୍ଯ୍ୟକ୍ରମ ଆପଣଙ୍କୁ ବାର୍ତ୍ତା ପଠାଇବା ଓ କଲ୍ କରିବା ବନ୍ଦ କରୁ?', optOutYes: 'ହଁ, ଯୋଗାଯୋଗ ବନ୍ଦ କରନ୍ତୁ', optOutCancel: 'ବାତିଲ କରନ୍ତୁ', optOutDone: 'ଠିକ ଅଛି। ଏହି କାର୍ଯ୍ୟକ୍ରମ ଆପଣଙ୍କ ସହ ଆଉ ଯୋଗାଯୋଗ କରିବ ନାହିଁ।', optOutFail: 'ଆପଣଙ୍କ ଅନୁରୋଧ ଲିପିବଦ୍ଧ ହୋଇପାରିଲା ନାହିଁ। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।', consentLine: 'ମୋ ଉତ୍ତରଗୁଡ଼ିକ କିପରି ବ୍ୟବହାର ହେବ ତାହା ମୁଁ ପଢ଼ିଛି (ଗୋପନୀୟତା ସୂଚନା) ଏବଂ ମୁଁ ସହମତ।', consentLineAgent: 'ପ୍ରାର୍ଥୀଙ୍କୁ ମୁଁ ଜଣାଇଛି ଯେ ତାଙ୍କ ଉତ୍ତରଗୁଡ଼ିକ କିପରି ବ୍ୟବହାର ହେବ, ଏବଂ ସେ ସହମତ।', consentNeeded: 'ଦାଖଲ କରିବା ପୂର୍ବରୁ ସହମତି ପାଇଁ ବାକ୍ସରେ ଟିକ୍ ଦିଅନ୍ତୁ।' },
  as: { submit: 'দাখিল কৰক', submitting: 'দাখিল কৰা হৈছে…', step: 'পদক্ষেপ', of: '/', ended: 'এইটো এনেদৰে লিপিবদ্ধ কৰা হ\'ব:', optOutLink: 'মোৰ সৈতে পুনৰ যোগাযোগ নকৰিব', optOutAsk: 'আপুনি বিচাৰে নেকি যে এই কাৰ্যসূচীয়ে আপোনাক বাৰ্তা পঠিওৱা আৰু কল কৰা বন্ধ কৰক?', optOutYes: 'হয়, যোগাযোগ বন্ধ কৰক', optOutCancel: 'বাতিল কৰক', optOutDone: 'ঠিক আছে। এই কাৰ্যসূচীয়ে আপোনাৰ সৈতে পুনৰ যোগাযোগ নকৰে।', optOutFail: 'আপোনাৰ অনুৰোধ লিপিবদ্ধ কৰিব পৰা নগ\'ল। অনুগ্ৰহ কৰি পুনৰ চেষ্টা কৰক।', consentLine: 'মোৰ উত্তৰসমূহ কেনেকৈ ব্যৱহাৰ কৰা হ\'ব সেয়া মই পঢ়িছোঁ (গোপনীয়তা জাননী) আৰু মই সন্মত।', consentLineAgent: 'প্ৰাৰ্থীক মই জনাইছোঁ যে তেওঁৰ উত্তৰসমূহ কেনেকৈ ব্যৱহাৰ কৰা হ\'ব, আৰু তেওঁ সন্মত।', consentNeeded: 'দাখিল কৰাৰ আগতে সন্মতিৰ বাবে বাকচত টিক দিয়ক।' },
  te: { submit: 'సమర్పించండి', submitting: 'సమర్పిస్తోంది…', step: 'దశ', of: '/', ended: 'ఇది ఇలా నమోదు చేయబడుతుంది:', optOutLink: 'నన్ను మళ్లీ సంప్రదించవద్దు', optOutAsk: 'ఈ కార్యక్రమం మీకు సందేశాలు పంపడం మరియు కాల్ చేయడం ఆపాలని మీరు కోరుకుంటున్నారా?', optOutYes: 'అవును, సంప్రదించడం ఆపండి', optOutCancel: 'రద్దు చేయండి', optOutDone: 'సరే. ఈ కార్యక్రమం మిమ్మల్ని మళ్లీ సంప్రదించదు.', optOutFail: 'మీ అభ్యర్థనను నమోదు చేయలేకపోయాము. దయచేసి మళ్లీ ప్రయత్నించండి.', consentLine: 'నా సమాధానాలు ఎలా ఉపయోగించబడతాయో నేను చదివాను (గోప్యతా నోటీసు) మరియు నేను అంగీకరిస్తున్నాను.', consentLineAgent: 'అభ్యర్థి సమాధానాలు ఎలా ఉపయోగించబడతాయో నేను వారికి చెప్పాను, మరియు వారు అంగీకరించారు.', consentNeeded: 'సమర్పించే ముందు అంగీకారం కోసం పెట్టెను టిక్ చేయండి.' },
  ta: { submit: 'சமர்ப்பிக்கவும்', submitting: 'சமர்ப்பிக்கப்படுகிறது…', step: 'படி', of: '/', ended: 'இது இவ்வாறு பதிவு செய்யப்படும்:', optOutLink: 'என்னை மீண்டும் தொடர்பு கொள்ள வேண்டாம்', optOutAsk: 'இந்தத் திட்டம் உங்களுக்குச் செய்திகள் அனுப்புவதையும் அழைப்பதையும் நிறுத்த வேண்டுமா?', optOutYes: 'ஆம், தொடர்பு கொள்வதை நிறுத்தவும்', optOutCancel: 'ரத்து செய்', optOutDone: 'சரி. இந்தத் திட்டம் உங்களை மீண்டும் தொடர்பு கொள்ளாது.', optOutFail: 'உங்கள் கோரிக்கையைப் பதிவு செய்ய முடியவில்லை. மீண்டும் முயற்சிக்கவும்.', consentLine: 'எனது பதில்கள் எவ்வாறு பயன்படுத்தப்படும் என்பதை நான் படித்தேன் (தனியுரிமை அறிவிப்பு), நான் ஒப்புக்கொள்கிறேன்.', consentLineAgent: 'விண்ணப்பதாரரின் பதில்கள் எவ்வாறு பயன்படுத்தப்படும் என்பதை நான் அவர்களிடம் கூறினேன், அவர்கள் ஒப்புக்கொள்கிறார்கள்.', consentNeeded: 'சமர்ப்பிக்கும் முன் ஒப்புதலுக்கான பெட்டியில் டிக் செய்யவும்.' },
  kn: { submit: 'ಸಲ್ಲಿಸಿ', submitting: 'ಸಲ್ಲಿಸಲಾಗುತ್ತಿದೆ…', step: 'ಹಂತ', of: '/', ended: 'ಇದನ್ನು ಹೀಗೆ ದಾಖಲಿಸಲಾಗುತ್ತದೆ:', optOutLink: 'ನನ್ನನ್ನು ಮತ್ತೆ ಸಂಪರ್ಕಿಸಬೇಡಿ', optOutAsk: 'ಈ ಕಾರ್ಯಕ್ರಮವು ನಿಮಗೆ ಸಂದೇಶ ಕಳುಹಿಸುವುದನ್ನು ಮತ್ತು ಕರೆ ಮಾಡುವುದನ್ನು ನಿಲ್ಲಿಸಬೇಕೆಂದು ನೀವು ಬಯಸುತ್ತೀರಾ?', optOutYes: 'ಹೌದು, ಸಂಪರ್ಕಿಸುವುದನ್ನು ನಿಲ್ಲಿಸಿ', optOutCancel: 'ರದ್ದುಮಾಡಿ', optOutDone: 'ಸರಿ. ಈ ಕಾರ್ಯಕ್ರಮವು ನಿಮ್ಮನ್ನು ಮತ್ತೆ ಸಂಪರ್ಕಿಸುವುದಿಲ್ಲ.', optOutFail: 'ನಿಮ್ಮ ವಿನಂತಿಯನ್ನು ದಾಖಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.', consentLine: 'ನನ್ನ ಉತ್ತರಗಳನ್ನು ಹೇಗೆ ಬಳಸಲಾಗುತ್ತದೆ ಎಂದು ನಾನು ಓದಿದ್ದೇನೆ (ಗೌಪ್ಯತಾ ಸೂಚನೆ) ಮತ್ತು ನಾನು ಒಪ್ಪುತ್ತೇನೆ.', consentLineAgent: 'ಅಭ್ಯರ್ಥಿಯ ಉತ್ತರಗಳನ್ನು ಹೇಗೆ ಬಳಸಲಾಗುತ್ತದೆ ಎಂದು ನಾನು ಅವರಿಗೆ ತಿಳಿಸಿದ್ದೇನೆ, ಮತ್ತು ಅವರು ಒಪ್ಪುತ್ತಾರೆ.', consentNeeded: 'ಸಲ್ಲಿಸುವ ಮೊದಲು ಒಪ್ಪಿಗೆಗಾಗಿ ಪೆಟ್ಟಿಗೆಯನ್ನು ಟಿಕ್ ಮಾಡಿ.' },
  ml: { submit: 'സമർപ്പിക്കുക', submitting: 'സമർപ്പിക്കുന്നു…', step: 'ഘട്ടം', of: '/', ended: 'ഇത് ഇങ്ങനെ രേഖപ്പെടുത്തും:', optOutLink: 'എന്നെ വീണ്ടും ബന്ധപ്പെടരുത്', optOutAsk: 'ഈ പരിപാടി നിങ്ങൾക്ക് സന്ദേശങ്ങൾ അയയ്ക്കുന്നതും വിളിക്കുന്നതും നിർത്തണമെന്ന് നിങ്ങൾ ആഗ്രഹിക്കുന്നുണ്ടോ?', optOutYes: 'അതെ, ബന്ധപ്പെടുന്നത് നിർത്തുക', optOutCancel: 'റദ്ദാക്കുക', optOutDone: 'ശരി. ഈ പരിപാടി നിങ്ങളെ ഇനി ബന്ധപ്പെടില്ല.', optOutFail: 'നിങ്ങളുടെ അഭ്യർത്ഥന രേഖപ്പെടുത്താൻ കഴിഞ്ഞില്ല. ദയവായി വീണ്ടും ശ്രമിക്കുക.', consentLine: 'എന്റെ ഉത്തരങ്ങൾ എങ്ങനെ ഉപയോഗിക്കുമെന്ന് ഞാൻ വായിച്ചു (സ്വകാര്യതാ അറിയിപ്പ്), ഞാൻ സമ്മതിക്കുന്നു.', consentLineAgent: 'ഉദ്യോഗാർത്ഥിയുടെ ഉത്തരങ്ങൾ എങ്ങനെ ഉപയോഗിക്കുമെന്ന് ഞാൻ അവരോട് പറഞ്ഞു, അവർ സമ്മതിക്കുന്നു.', consentNeeded: 'സമർപ്പിക്കുന്നതിന് മുമ്പ് സമ്മതത്തിനായി ബോക്സിൽ ടിക്ക് ചെയ്യുക.' },
  ur: { submit: 'جمع کریں', submitting: 'جمع کیا جا رہا ہے…', step: 'مرحلہ', of: '/', ended: 'اسے اس طرح درج کیا جائے گا:', optOutLink: 'مجھ سے دوبارہ رابطہ نہ کریں', optOutAsk: 'کیا آپ چاہتے ہیں کہ یہ پروگرام آپ کو پیغامات بھیجنا اور کال کرنا بند کر دے؟', optOutYes: 'ہاں، رابطہ کرنا بند کریں', optOutCancel: 'منسوخ کریں', optOutDone: 'ٹھیک ہے۔ یہ پروگرام آپ سے دوبارہ رابطہ نہیں کرے گا۔', optOutFail: 'آپ کی درخواست درج نہیں ہو سکی۔ براہِ کرم دوبارہ کوشش کریں۔', consentLine: 'میں نے پڑھ لیا ہے کہ میرے جوابات کا استعمال کیسے ہوگا (رازداری کا نوٹس) اور میں متفق ہوں۔', consentLineAgent: 'میں نے امیدوار کو بتا دیا ہے کہ ان کے جوابات کا استعمال کیسے ہوگا، اور وہ متفق ہیں۔', consentNeeded: 'جمع کرنے سے پہلے رضامندی کے لیے خانے پر نشان لگائیں۔' },
};

/** Human-readable labels for the disposition codes a form can end on. */
const DISPOSITION_LABELS: Record<string, string> = {
  WrongContact: 'Wrong Contact',
  TrainingNotConfirmed: 'Training Not Confirmed',
  Completed: 'Completed',
};

/**
 * Endings that close the interaction without a survey answer (the API's
 * ResponseDisposition.Terminal). Only these skip the consent line. A form can
 * also end early on "Completed" (an "Others" answer that stops the survey); the
 * candidate has still answered, so consent is needed, as the API requires.
 */
const TERMINAL_DISPOSITIONS = ['wrongcontact', 'trainingnotconfirmed'];

function isTerminal(code: string | null): boolean {
  return !!code && TERMINAL_DISPOSITIONS.includes(code.toLowerCase());
}

/**
 * The "I agree" tick box, the privacy notice link and "Do not contact me again". Off since 24 Dec 2026 by
 * decision of the project owner, to be worked on later. Set to true to bring all three back. While it is off, answers are sent
 * without consent (consentGiven false, no consent record), so the API setting Consent:Enforce must stay false.
 */
const SHOW_PRIVACY_LINES: boolean = false;

/** Languages written right to left. */
const RTL_LANGUAGES = ['ur'];

/** Display names for the language selector; falls back to the raw code. */
const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  hi: 'हिन्दी',
  mr: 'मराठी',
  pa: 'ਪੰਜਾਬੀ',
  bn: 'বাংলা',
  ta: 'தமிழ்',
  te: 'తెలుగు',
  gu: 'ગુજરાતી',
  kn: 'ಕನ್ನಡ',
  ml: 'മലയാളം',
  or: 'ଓଡ଼ିଆ',
  as: 'অসমীয়া',
  ur: 'اردو',
};

/**
 * The single generic candidate form page (/form/:token). Validates the token,
 * downloads the server-side HTML template, injects it into the app layout, and
 * runs the data-* engine for behaviour, validation and submission. It never
 * navigates away from the SPA and requires no per-form Angular code.
 */
@Component({
  selector: 'app-form-render-page',
  imports: [],
  templateUrl: './form-render-page.html',
  styleUrl: './form-render-page.scss',
})
export class FormRenderPage {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(PublicFormService);
  private readonly noticeService = inject(PrivacyNoticeService);
  private readonly sanitizer = inject(DomSanitizer);

  private readonly token = this.route.snapshot.paramMap.get('token') ?? '';

  // Agent-assisted filling (the dialer's agent screen): the agent link variant carries
  // ?src=agent plus optional agentId/callId — passed through on submit so the
  // response records who filled the form. Absent for candidate links.
  private readonly source = this.route.snapshot.queryParamMap.get('src');
  private readonly agentId = this.route.snapshot.queryParamMap.get('agentId');
  private readonly callId = this.route.snapshot.queryParamMap.get('callId');

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly submitting = signal(false);
  protected readonly submitted = signal(false);
  protected readonly info = signal<FormTokenInfo | null>(null);
  protected readonly html = signal<SafeHtml | null>(null);
  protected readonly validationErrors = signal<string[]>([]);

  /** See SHOW_PRIVACY_LINES. */
  protected readonly showPrivacyLines: boolean = SHOW_PRIVACY_LINES;

  /**
   * "Do not contact me again". idle -> confirm (asks once, so a mis-tap does nothing) -> sending -> done.
   * Withdrawing is always possible from a valid link, including after the form has been submitted.
   */
  protected readonly optOutState = signal<'idle' | 'confirm' | 'sending' | 'done' | 'error'>('idle');

  /**
   * The privacy notice this form links to, in the form's current language: its title and version. Null until it loads,
   * or if the notice file is unavailable (the form never depends on it).
   */
  protected readonly notice = signal<RenderedNotice | null>(null);

  /**
   * Consent (CON-01/02). The page asks for one explicit agreement before Submit and sends it, with the notice version,
   * so the server can record when, how and under which notice the person agreed. A template that already has its own
   * required "Consent" checkbox is used as it is, so the person is never asked twice. An interaction that ends early
   * (a wrong number) needs no agreement. The line is built into the page, not read from the notice file, so a missing
   * notice file can never make submitting impossible.
   */
  protected readonly consentChecked = signal(false);
  protected readonly hasOwnConsent = signal(false);
  protected readonly needsConsentLine = computed(
    () => this.showPrivacyLines && !this.hasOwnConsent() && !isTerminal(this.steps().disposition),
  );

  /** Link to the full notice, for this form and language. */
  protected readonly noticeLink = computed(() => {
    const form = this.info()?.formName;
    const lang = this.currentLang();
    return '/privacy?lang=' + encodeURIComponent(lang) + (form ? '&form=' + encodeURIComponent(form) : '');
  });

  private loadNotice(): void {
    this.noticeService.render(this.currentLang(), this.info()?.formName).subscribe((n) => this.notice.set(n));
  }

  /**
   * Stepped-disclosure state for forms that declare data-step sections. Forms
   * without them report a single always-submittable step, so the chrome below
   * simply never appears for them.
   */
  protected readonly steps = signal<StepsSnapshot>({ current: 1, total: 1, disposition: null, canSubmit: true });

  /** True only for a multi-step instrument — drives the "Step N of M" indicator. */
  protected readonly stepped = computed(() => this.steps().total > 1);

  /** Label for the outcome a data-end answer will record, or null. */
  protected readonly dispositionLabel = computed(() => {
    const code = this.steps().disposition;
    return code ? DISPOSITION_LABELS[code] ?? code : null;
  });

  // Localisation
  protected readonly languages = signal<string[]>([]);
  protected readonly currentLang = signal<string>('en');
  /** English plus any translated languages found in the form. */
  protected readonly selectableLanguages = computed<string[]>(() => [
    'en',
    ...this.languages().filter((l) => l !== 'en'),
  ]);

  private readonly formHost = viewChild<ElementRef<HTMLElement>>('formHost');

  protected langName(code: string): string {
    return LANGUAGE_NAMES[code] ?? code;
  }

  /** Urdu is written right to left; every other form language left to right. */
  protected readonly textDirection = computed(() => (RTL_LANGUAGES.includes(this.currentLang()) ? 'rtl' : 'ltr'));

  /** Translates an app-chrome string id for the current language (English fallback). */
  protected t(key: string): string {
    const lang = this.currentLang();
    return UI_STRINGS[lang]?.[key] ?? UI_STRINGS['en'][key] ?? key;
  }

  protected askOptOut(): void {
    this.optOutState.set('confirm');
  }

  protected cancelOptOut(): void {
    this.optOutState.set('idle');
  }

  protected confirmOptOut(): void {
    if (this.optOutState() === 'sending' || !this.token) return;
    this.optOutState.set('sending');
    this.api.optOut(this.token).subscribe({
      next: (res) => this.optOutState.set(res.success ? 'done' : 'error'),
      error: () => this.optOutState.set('error'),
    });
  }

  protected changeLanguage(lang: string): void {
    this.currentLang.set(lang);
    this.loadNotice();
    const host = this.formHost()?.nativeElement ?? null;
    if (!host) return;
    applyLanguage(host, lang);
    // applyLanguage restores the authored text, tokens and all — re-substitute.
    applyTextTokens(host, this.info()?.prefill ?? null);
  }

  constructor() {
    afterNextRender(() => this.load());
  }

  private load(): void {
    if (!this.token) {
      this.error.set('This form link is missing its token.');
      this.loading.set(false);
      return;
    }

    this.api.validateToken(this.token).subscribe({
      next: (res) => {
        if (!res.success || !res.data) {
          this.fail(res.message || 'This link is invalid or has expired.');
          return;
        }
        this.info.set(res.data);
        this.loadNotice();

        // Already submitted with this token → show the thank-you view, skip the form.
        if (res.data.alreadySubmitted) {
          this.submitted.set(true);
          this.loading.set(false);
          return;
        }

        this.downloadTemplate(res.data);
      },
      error: (err) => this.fail(err?.error?.message || 'This link is invalid or has expired.'),
    });
  }

  private downloadTemplate(info: FormTokenInfo): void {
    this.api.downloadTemplate(info.htmlFile).subscribe({
      next: (raw) => {
        this.html.set(this.sanitizer.bypassSecurityTrustHtml(raw));
        this.loading.set(false);
        this.wire();
      },
      error: () => this.fail('The form could not be loaded. Please try again later.'),
    });
  }

  private wire(attempt = 0): void {
    const host = this.formHost()?.nativeElement ?? null;
    if (!host) {
      if (attempt < 10) setTimeout(() => this.wire(attempt + 1), 30);
      return;
    }
    applyStaticAttributes(host);
    this.hasOwnConsent.set(!!host.querySelector('input[name="Consent"]'));
    // Pre-fill known candidate values before wiring visibility, so any data-show/hide
    // conditions evaluate against the pre-filled answers.
    prefill(host, this.info()?.prefill ?? null);
    wireVisibility(host);
    // After wireVisibility, so a step's completeness is judged against the
    // data-show reveals that are actually on screen.
    wireSteps(host, (state) => this.steps.set(state));

    // Localise: discover the form's languages and open it in the message's language.
    const langs = availableLanguages(host);
    this.languages.set(langs);
    const requested = (this.info()?.language ?? '').trim().toLowerCase();
    const initial = requested && langs.includes(requested) ? requested : 'en';
    this.currentLang.set(initial);
    this.loadNotice();
    applyLanguage(host, initial);
    // Last: applyLanguage has captured each element's authored default by now, so
    // substituting values into the text cannot be mistaken for the default.
    applyTextTokens(host, this.info()?.prefill ?? null);
  }

  protected submit(): void {
    const host = this.formHost()?.nativeElement ?? null;
    if (!host || !this.info()) return;

    const errors = validate(host);
    if (errors.length > 0) {
      this.validationErrors.set(errors.map((e) => e.message));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const values = serialize(host);

    // Agreement: the template's own Consent box if it has one, otherwise the line this page adds. A wrong-contact
    // style ending needs none.
    const endsEarly = isTerminal(this.steps().disposition);
    const consentGiven = this.hasOwnConsent() ? !!values['Consent'] : this.consentChecked();
    const consentNeeded = this.showPrivacyLines || this.hasOwnConsent();
    if (consentNeeded && !consentGiven && !endsEarly) {
      this.validationErrors.set([this.t('consentNeeded')]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    this.validationErrors.set([]);
    this.submitting.set(true);

    this.api.submit({
      token: this.token,
      consentGiven,
      // Only when the page linked to the notice: never record that a person was shown one they could not see.
      noticeVersion: this.showPrivacyLines ? (this.notice()?.version ?? null) : null,
      values,
      source: this.source,
      agentId: this.agentId,
      callId: this.callId,
      // Whatever the language switcher was left on at submit time.
      language: this.currentLang(),
      // Set when a data-end answer closed the interaction early (clause 7).
      disposition: this.steps().disposition,
    }).subscribe({
      next: (res) => {
        this.submitting.set(false);
        if (res.success) {
          this.submitted.set(true);
        } else {
          this.validationErrors.set([res.message || 'Submission failed. Please try again.']);
        }
      },
      error: (err) => {
        this.submitting.set(false);
        this.validationErrors.set([err?.error?.message || 'Submission failed. Please try again.']);
      },
    });
  }

  private fail(message: string): void {
    this.error.set(message);
    this.loading.set(false);
  }
}
