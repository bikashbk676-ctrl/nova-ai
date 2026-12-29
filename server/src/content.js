/** Built-in study content, so lessons and quizzes work even without an AI key. */
export const SUBJECTS = { english: 'English', math: 'Mathematics', cs: 'Computer Science' };

export const LESSONS = {
  english: [
    ['Present simple vs present continuous', 'Use the present simple for habits and facts: "I study every evening." Use the present continuous for actions happening now: "I am studying now."', 'नियमित काम: I play. अहिले भइरहेको काम: I am playing.', 'Write three habits and three things happening right now.'],
    ['Articles: a, an, the', 'Use "a" before a consonant sound and "an" before a vowel sound. Use "the" for a specific thing both people know: "I saw a dog. The dog was small."', 'आवाज हेर्नुहोस्, अक्षर होइन: an hour, a university.', 'Describe five objects in your room using a, an and the.'],
    ['Past simple', 'The past simple describes finished actions: "She walked to school yesterday." Irregular verbs change form: go → went, see → saw.', 'सकिएको कामको लागि past simple प्रयोग हुन्छ।', 'Tell what you did yesterday in five sentences.'],
    ['Prepositions of time', 'at + clock time (at 5 pm), on + days and dates (on Sunday), in + months, years and parts of the day (in June, in the morning).', 'at = घडीको समय, on = दिन, in = महिना वा वर्ष।', 'Write your weekly routine using at, on and in.'],
  ],
  math: [
    ['Percentages', '"Percent" means out of 100. To find 15% of 240: 10% is 24 and 5% is 12, so 15% is 36.', 'प्रतिशत भनेको सयमा कति भन्ने हो।', 'Find 20% of 350 and 5% of 90.'],
    ['Linear equations', 'Do the same thing to both sides. For 3x + 5 = 20: subtract 5 to get 3x = 15, then divide by 3, so x = 5.', 'दुवैतिर उही क्रिया गर्नुहोस्।', 'Solve 4x − 7 = 21 and 2x + 9 = 3x + 2.'],
    ['Area and perimeter', 'A rectangle of length l and width w has area l × w and perimeter 2(l + w). Area is in square units.', 'क्षेत्रफल भित्रको ठाउँ हो, परिमिति वरिपरिको लम्बाइ।', 'Measure a book and calculate both.'],
    ['Fractions', 'To add fractions, make the denominators equal: 1/3 + 1/4 = 4/12 + 3/12 = 7/12.', 'हर बराबर बनाएर मात्र जोड्नुहोस्।', 'Work out 2/5 + 1/3.'],
  ],
  cs: [
    ['What is an algorithm?', 'An algorithm is a finite list of clear steps that solves a problem. A recipe is one. Good algorithms are correct and use little time and memory.', 'समस्या समाधान गर्ने क्रमबद्ध चरणहरू नै algorithm हो।', 'Write steps to find the largest of ten numbers.'],
    ['Variables and data types', 'A variable is a named box for a value. Common types are numbers, strings (text) and booleans (true or false).', 'Variable भनेको मान राख्ने नाम भएको बाकस हो।', 'In any language, store your name and age and print them.'],
    ['Binary numbers', 'Computers use two digits, 0 and 1. Place values double from the right: 1, 2, 4, 8. So 1011 = 8 + 2 + 1 = 11.', 'Binary मा हरेक स्थानको मान दोब्बर हुँदै जान्छ।', 'Convert 13 and 22 to binary.'],
    ['How the web works', 'Your browser asks a DNS server for the address of a site, sends an HTTP request to that server, and draws the page from the response.', 'Browser ले request पठाउँछ, server ले response दिन्छ।', 'Explain the steps to a friend in your own words.'],
  ],
};

export const BANK = {
  english: [
    ['She ___ to school every day.', ['goes', 'go', 'going', 'gone'], 'With he/she/it the present simple adds -s or -es.'],
    ['I saw ___ elephant.', ['an', 'a', 'the a', 'some'], '"Elephant" starts with a vowel sound.'],
    ['Past of "go" is ___.', ['went', 'goed', 'gone', 'going'], '"Go" is irregular.'],
    ['We meet ___ Monday.', ['on', 'in', 'at', 'by the'], 'Days take "on".'],
    ['They ___ football right now.', ['are playing', 'plays', 'played', 'play'], '"Right now" needs the present continuous.'],
    ['Opposite of "difficult" is ___.', ['easy', 'hard', 'heavy', 'long'], '"Easy" means not difficult.'],
  ],
  cs: [
    ['Which number is binary 101?', ['5', '3', '6', '101'], '4 + 0 + 1 = 5.'],
    ['CPU stands for ___.', ['Central Processing Unit', 'Computer Personal Unit', 'Central Program Utility', 'Control Power Unit'], 'It executes instructions.'],
    ['Which is a boolean value?', ['true', '"hello"', '42', '3.14'], 'Booleans are true or false.'],
    ['Which memory is lost at power off?', ['RAM', 'SSD', 'Hard disk', 'DVD'], 'RAM is volatile.'],
    ['A loop is used to ___.', ['repeat steps', 'store text', 'connect to Wi-Fi', 'delete files'], 'Loops repeat a block of code.'],
    ['HTTPS differs from HTTP because it is ___.', ['encrypted', 'offline', 'free of servers', 'only for images'], 'HTTPS uses TLS encryption.'],
  ],
};
