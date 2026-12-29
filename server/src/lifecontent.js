/** Built-in lifestyle content. Used as-is, with no AI key needed. */
const W = (s) => s.split('\n').map((l) => { const [word, meaning, nepali, example] = l.split('|'); return { word, meaning, nepali, example }; });
export const WORDS = W(`improve|to make something better|सुधार गर्नु|I want to improve my English.
schedule|a plan of times|समय तालिका|My schedule is busy today.
confident|sure of yourself|आत्मविश्वासी|She speaks in a confident voice.
borrow|to take and give back later|सापट लिनु|May I borrow your pen?
arrive|to reach a place|आइपुग्नु|We arrive at college at seven.
explain|to make something clear|बुझाउनु|Can you explain this question?
decide|to choose|निर्णय गर्नु|I decided to study early.
healthy|well and strong|स्वस्थ|Sleep keeps you healthy.
assignment|work given by a teacher|गृहकार्य|I finished my assignment.
curious|wanting to know|जिज्ञासु|He is curious about computers.
polite|kind and respectful|विनम्र|It is polite to say thank you.
discount|a lower price|छुट|Is there a discount on this bag?
habit|something you do often|बानी|Reading is a good habit.
invite|to ask someone to come|निम्तो दिनु|They invited me to a party.
remember|to keep in mind|सम्झनु|Remember to drink water.
practice|to do again to get better|अभ्यास गर्नु|I practise speaking every day.
library|a place with books|पुस्तकालय|I study in the library.
receipt|paper showing you paid|रसिद|Please keep the receipt.
nervous|a little afraid|डराएको|I feel nervous before exams.
suggest|to give an idea|सुझाव दिनु|Can you suggest a good book?
prepare|to get ready|तयारी गर्नु|I prepare my bag at night.
neighbour|a person living nearby|छिमेकी|Our neighbour is friendly.
opinion|what you think|विचार|In my opinion, it is useful.
available|ready to use or get|उपलब्ध|Is this size available?
introduce|to say who someone is|परिचय गराउनु|Let me introduce my friend.
journey|travel from place to place|यात्रा|The journey takes an hour.
solve|to find the answer|समाधान गर्नु|We can solve this problem.
punctual|on time|समयमा आउने|A punctual student is never late.
encourage|to give hope or support|हौसला दिनु|Teachers encourage us.
relax|to rest your mind|आराम गर्नु|I relax after lunch.`);

export const CHALLENGES = [
  ['Introduce yourself in five sentences.', 'आफ्नो परिचय पाँच वाक्यमा दिनुहोस्।'],
  ['Describe your morning using "first", "then" and "after that".', 'आफ्नो बिहानी क्रमसँग बताउनुहोस्।'],
  ['Talk for one minute about your favourite food.', 'मनपर्ने खानाबारे एक मिनेट बोल्नुहोस्।'],
  ['Ask three questions you could ask a new classmate.', 'नयाँ साथीलाई सोध्ने तीन प्रश्न भन्नुहोस्।'],
  ['Explain how to reach your college from home.', 'घरबाट कलेज पुग्ने बाटो बताउनुहोस्।'],
  ['Say what you did yesterday, using past tense.', 'हिजो के गर्नुभयो, भूतकालमा भन्नुहोस्।'],
  ['Describe a person you admire.', 'आफूलाई मन पर्ने व्यक्तिको वर्णन गर्नुहोस्।'],
  ['Talk about one thing you want to learn and why.', 'के सिक्न चाहनुहुन्छ र किन, भन्नुहोस्।'],
];

export const FACTS = [
  ['Mount Everest is called Sagarmatha in Nepali.', 'माउन्ट एभरेस्टलाई नेपालीमा सगरमाथा भनिन्छ।'],
  ["Nepal's flag is not a rectangle.", 'नेपालको झण्डा आयताकार छैन।'],
  ['Honey can stay good for many years when sealed.', 'राम्ररी बन्द गरेको मह धेरै वर्षसम्म बिग्रँदैन।'],
  ['An octopus has three hearts.', 'अक्टोपसका तीनवटा मुटु हुन्छन्।'],
  ['Light from the Sun takes about eight minutes to reach Earth.', 'सूर्यको प्रकाश पृथ्वीमा आइपुग्न करिब आठ मिनेट लाग्छ।'],
  ['The word "robot" comes from a Czech word for forced work.', '"रोबोट" शब्द चेक भाषाबाट आएको हो।'],
  ['Lumbini in Nepal is the birthplace of Gautama Buddha.', 'गौतम बुद्धको जन्म नेपालको लुम्बिनीमा भएको हो।'],
  ['Bananas are berries to a botanist, but strawberries are not.', 'वनस्पति विज्ञानमा केरा बेरी हो, स्ट्रबेरी होइन।'],
];

export const SCENARIOS = {
  free: ['Free conversation', 'You chat naturally about the student\'s day and interests.', 'Hello! How is your day going?'],
  shopping: ['Shopping', 'You are a shop assistant in a clothes shop.', 'Hello, welcome! What are you looking for today?'],
  college: ['At college', 'You are a classmate talking about classes and assignments.', 'Hey! Did you finish the assignment for today?'],
  meeting: ['Meeting people', 'You are a friendly person meeting the student for the first time.', 'Hi, I don\'t think we have met. I am Sam. What is your name?'],
  restaurant: ['At a restaurant', 'You are a waiter taking an order.', 'Good evening! May I take your order?'],
  directions: ['Asking directions', 'You are a local person helping with directions.', 'Hi there, you look a little lost. Where would you like to go?'],
};

/** Each exercise: [name, seconds, how to do it, easier option, figure]. */
const E = {
  march: ['March in place', 60, 'Stand tall and lift your knees one at a time at a comfortable pace. Swing your arms.', 'Keep your feet low, or march while sitting.', 'march'],
  arms: ['Arm circles', 40, 'Reach your arms out to the sides and draw small circles, forwards then backwards.', 'Make smaller circles or rest one arm.', 'arms'],
  side: ['Side stretch', 40, 'Reach one arm overhead and lean gently to the other side. Change sides.', 'Do it sitting, with a smaller lean.', 'side'],
  squat: ['Sit-to-stand', 45, 'Sit towards the front of a steady chair, stand up, then sit down slowly.', 'Push off with your hands.', 'squat'],
  wall: ['Wall push-up', 45, 'Hands on a wall at shoulder height. Bend your elbows to bring your chest closer, then push back.', 'Stand closer to the wall.', 'wall'],
  calf: ['Heel raises', 40, 'Hold a wall or chair. Rise onto your toes, then lower slowly.', 'Rise only a little.', 'calf'],
  fold: ['Gentle forward reach', 40, 'With soft knees, reach towards your shins and hang comfortably. Come up slowly.', 'Rest your hands on your thighs.', 'fold'],
  breathe: ['Slow breathing', 60, 'Breathe in through your nose for four counts and out for six.', 'Breathe at any comfortable pace.', 'breathe'],
};
const R = (name, keys) => ({ name, exercises: keys.map((k) => { const [n, seconds, how, easier, figure] = E[k]; return { id: k, name: n, seconds, how, easier, figure }; }) });
export const ROUTINES = [
  R('Easy mobility', ['march', 'arms', 'side', 'fold', 'breathe']),
  R('Gentle strength', ['march', 'squat', 'wall', 'calf', 'breathe']),
  R('Stretch and unwind', ['arms', 'side', 'fold', 'breathe']),
  R('Short indoor move', ['march', 'squat', 'arms', 'calf', 'side']),
];
