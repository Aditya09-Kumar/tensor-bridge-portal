// 60 beginner C++ & logical thinking problems: 10 levels x 6 problems each.
// Strictly 2 Easy, 2 Medium, 2 Difficult (Hard) per level.
// Scope strictly beginner C++ (no arrays, pointers, classes, objects, recursion, or advanced data structures).

const PROBLEMS = [
  // ================= LEVEL 1: Introduction to C++, Hello World & cout =================
  {
    id: 'l1_p1',
    level: 1,
    number: 1,
    difficulty: 'Easy',
    type: 'mc',
    prompt: 'What does a C++ compiler do before your program runs?',
    choices: [
      'Translates your human-readable C++ code into binary machine instructions and checks grammar rules',
      'Uploads your C++ file to the internet automatically',
      'Deletes comments and replaces variables with random numbers'
    ],
    answer: 0,
    hint: 'Computers only understand 0s and 1s, so a translator tool checks your code first.',
    explanation: 'A compiler checks your syntax and converts C++ source code into machine code the CPU can run.'
  },
  {
    id: 'l1_p2',
    level: 1,
    number: 2,
    difficulty: 'Easy',
    type: 'fill',
    prompt: 'Complete the line to include the C++ Input/Output header needed for cout:',
    code: '#include <________>',
    accepted: ['iostream', '<iostream>', '#include <iostream>'],
    hint: 'It stands for input-output stream.',
    explanation: '#include <iostream> brings in cout and cin tools.'
  },
  {
    id: 'l1_p3',
    level: 1,
    number: 3,
    difficulty: 'Medium',
    type: 'fix',
    prompt: 'Find and fix the missing grammar mistake on line 5 (type the corrected line 5):',
    code: '#include <iostream>\nusing namespace std;\nint main() {\n    cout << "AI Camp"\n    return 0;\n}',
    accepted: ['cout << "AI Camp";', 'cout<<"AI Camp";', 'cout << "AI Camp" << endl;'],
    hint: 'In C++, almost every instruction inside main() must end like a full stop.',
    explanation: 'Statements in C++ end with a semicolon (;).'
  },
  {
    id: 'l1_p4',
    level: 1,
    number: 4,
    difficulty: 'Medium',
    type: 'predict',
    prompt: 'Predict the exact screen output printed by this program:',
    code: 'cout << "Hello";\ncout << " ";\ncout << "World!" << endl;\ncout << "Ready";',
    output: 'Hello World!\nReady',
    hint: 'Without endl, cout stays on the same line.',
    explanation: '"Hello", " ", and "World!" appear on line 1; endl then moves "Ready" to line 2.'
  },
  {
    id: 'l1_p5',
    level: 1,
    number: 5,
    difficulty: 'Difficult',
    type: 'write',
    practicalExerciseId: 'ex1',
    prompt: 'Core Exercise #1: Write a complete C++ program that prints Hello World! on the screen and finishes with return 0;.',
    must: ['#include\\s*<iostream>', 'using\\s+namespace\\s+std\\s*;', 'int\\s+main\\s*\\(\\s*\\)', 'cout\\s*<<', 'Hello\\s+World', 'return\\s+0\\s*;'],
    mustNot: ['printf\\s*\\('],
    hint: 'Use #include <iostream>, using namespace std;, int main() { cout << "Hello World!" << endl; return 0; }.',
    explanation: 'A complete C++ skeleton includes iostream, std namespace, int main(), cout << "Hello World!", and return 0;.'
  },
  {
    id: 'l1_p6',
    level: 1,
    number: 6,
    difficulty: 'Difficult',
    type: 'predict',
    prompt: 'Trace every line carefully and write the exact multi-line output:',
    code: 'cout << "C++";\ncout << "Quest" << endl;\ncout << "Level " << 1;',
    output: 'C++Quest\nLevel 1',
    hint: 'The first two cout statements share line 1 until endl moves to line 2.',
    explanation: '"C++" and "Quest" join on line 1, endl breaks to line 2, and "Level 1" prints on line 2.'
  },

  // ================= LEVEL 2: Variables, Data Types & cin =================
  {
    id: 'l2_p1',
    level: 2,
    number: 1,
    difficulty: 'Easy',
    type: 'mc',
    prompt: 'Which C++ data type stores exactly ONE single letter like \'A\' in single quotes?',
    choices: ['int', 'char', 'string', 'double'],
    answer: 1,
    hint: 'Short for character; uses single quotes like \'A\'.',
    explanation: 'char stores a single character inside single quotes, while string uses double quotes.'
  },
  {
    id: 'l2_p2',
    level: 2,
    number: 2,
    difficulty: 'Easy',
    type: 'fill',
    prompt: 'Fill in the missing keyword and arrows to read an integer from the keyboard into age:',
    code: 'int age;\n____ __ age;',
    accepted: ['cin >> age', 'cin >> age;', 'cin>>age', 'cin>>age;'],
    hint: 'cin pulls data INTO the variable using >>.',
    explanation: 'cin >> age reads user input from the keyboard into the age box.'
  },
  {
    id: 'l2_p3',
    level: 2,
    number: 3,
    difficulty: 'Medium',
    type: 'fix',
    prompt: 'Find the mistake in declaring a student name and write the corrected line:',
    code: '#include <iostream>\n#include <string>\nusing namespace std;\nint main() {\n    string city = \'Pune\';\n    cout << city;\n}',
    accepted: ['string city = "Pune";', 'string city="Pune";'],
    hint: 'Strings of text need double quotes, not single quotes.',
    explanation: 'A string literal must be enclosed in double quotes "..." rather than single quotes.'
  },
  {
    id: 'l2_p4',
    level: 2,
    number: 4,
    difficulty: 'Medium',
    type: 'predict',
    prompt: 'What is the exact output when 7.9 is stored into an int box?',
    code: 'int whole = 7.9;\ndouble exact = 7.9;\ncout << whole << endl;\ncout << exact << endl;',
    output: '7\n7.9',
    hint: 'An int variable chops off digits after the decimal point — it does NOT round up.',
    explanation: 'Storing 7.9 in int keeps 7 (truncation), while double preserves 7.9.'
  },
  {
    id: 'l2_p5',
    level: 2,
    number: 5,
    difficulty: 'Difficult',
    type: 'write',
    prompt: 'Write a complete C++ program that declares an int variable age and a string variable name, reads both with cin, and prints them with cout.',
    must: ['#include\\s*<iostream>', '#include\\s*<string>', 'int\\s+main\\s*\\(', '\\bint\\b', '\\bstring\\b', 'cin\\s*>>', 'cout\\s*<<', 'return\\s+0\\s*;'],
    hint: 'Include both <iostream> and <string>, declare variables, read with cin >>, and output with cout <<.',
    explanation: 'Interactive C++ programs include <string> for text, declare typed boxes, read input via cin >>, and print with cout <<.'
  },
  {
    id: 'l2_p6',
    level: 2,
    number: 6,
    difficulty: 'Difficult',
    type: 'write',
    prompt: 'Write a complete C++ program that reads two ints a and b using cin, swaps their values using a third variable temp, and prints the swapped values.',
    must: ['#include\\s*<iostream>', 'int\\s+main\\s*\\(', 'cin\\s*>>', '\\btemp\\b', 'cout\\s*<<'],
    hint: 'Save a into temp (int temp = a;), assign a = b;, then assign b = temp;.',
    explanation: 'A temporary variable temp prevents overwriting a before copying it into b.'
  },

  // ================= LEVEL 3: Arithmetic Operations (+, -, *, /, %) =================
  {
    id: 'l3_p1',
    level: 3,
    number: 1,
    difficulty: 'Easy',
    type: 'mc',
    prompt: 'Which symbol multiplies two numbers in C++?',
    choices: ['x', '×', '*', '#'],
    answer: 2,
    hint: 'Look above the 8 key on your keyboard.',
    explanation: 'C++ always uses the asterisk (*) for multiplication.'
  },
  {
    id: 'l3_p2',
    level: 3,
    number: 2,
    difficulty: 'Easy',
    type: 'predict',
    prompt: 'What does this arithmetic program print?',
    code: 'int a = 17, b = 5;\ncout << a / b << " " << a % b;',
    output: '3 2',
    hint: '17 divided by 5 gives whole quotient 3 and remainder 2.',
    explanation: 'Integer / gives the whole quotient (3), and % gives the remainder (2).'
  },
  {
    id: 'l3_p3',
    level: 3,
    number: 3,
    difficulty: 'Medium',
    type: 'fix',
    prompt: 'This program should store 4.5 (exact decimal average of 5 and 4), but it prints 4! Write the fixed line 2:',
    code: 'int a = 5, b = 4;\ndouble avg = (a + b) / 2;\ncout << avg;',
    accepted: [
      'double avg = (a + b) / 2.0;',
      'double avg = (a + b) / 2.0',
      'avg = (a + b) / 2.0;',
      'double avg = (double)(a + b) / 2;',
      'double avg = (a + b) * 1.0 / 2;'
    ],
    hint: 'Both (a + b) and 2 are ints! Make one of them a decimal like 2.0.',
    explanation: 'Dividing by 2.0 forces decimal division so 9 / 2.0 evaluates to 4.5.'
  },
  {
    id: 'l3_p4',
    level: 3,
    number: 4,
    difficulty: 'Medium',
    type: 'predict',
    prompt: 'Predict the output carefully (remember order of operations):',
    code: 'cout << 2 + 3 * 4 << endl;\ncout << (2 + 3) * 4 << endl;',
    output: '14\n20',
    hint: 'Multiplication happens before addition unless brackets force addition first.',
    explanation: '2 + (3*4) = 14 on line 1; (2+3)*4 = 20 on line 2.'
  },
  {
    id: 'l3_p5',
    level: 3,
    number: 5,
    difficulty: 'Difficult',
    type: 'write',
    practicalExerciseId: 'ex2',
    prompt: 'Core Exercises #2–#5: Write a complete C++ program that reads two ints a and b via cin and prints their sum (a+b), difference (a-b), product (a*b), and decimal quotient using double (e.g. a * 1.0 / b).',
    must: ['#include\\s*<iostream>', 'int\\s+main\\s*\\(', 'cin\\s*>>', '\\+', '-', '\\*', '/', 'double|1\\.0', 'cout\\s*<<'],
    hint: 'Read a and b with cin >> a >> b;, print a+b, a-b, a*b, and convert one operand to double for quotient.',
    explanation: 'Using a double operand or * 1.0 preserves decimals during division alongside +, -, and *.'
  },
  {
    id: 'l3_p6',
    level: 3,
    number: 6,
    difficulty: 'Difficult',
    type: 'predict',
    prompt: 'Predict the exact output mixing integer division, decimal division, and modulus:',
    code: 'int x = 9;\ncout << x / 2 << " " << x / 2.0 << " " << x % 4;',
    output: '4 4.5 1',
    hint: '9 / 2 drops decimals, 9 / 2.0 keeps decimals, and 9 % 4 gives the remainder.',
    explanation: '9 / 2 = 4, 9 / 2.0 = 4.5, and 9 % 4 = 1 (remainder of 9 divided by 4).'
  },

  // ================= LEVEL 4: Conditional Statements (if, if-else, else-if) =================
  {
    id: 'l4_p1',
    level: 4,
    number: 1,
    difficulty: 'Easy',
    type: 'mc',
    prompt: 'Which operator asks "Is x equal to 10?" inside an if condition?',
    choices: ['x = 10', 'x == 10', 'x := 10', 'x != 10'],
    answer: 1,
    hint: 'Single = stores a value; double checks equality.',
    explanation: '== compares two values for equality; single = assigns a value.'
  },
  {
    id: 'l4_p2',
    level: 4,
    number: 2,
    difficulty: 'Easy',
    type: 'fill',
    prompt: 'Complete the condition to check if an integer num is EVEN:',
    code: 'if (num __ 2 == 0) {\n    cout << "Even";\n}',
    accepted: ['%', 'num % 2 == 0', 'if (num % 2 == 0)'],
    hint: 'An even number leaves remainder 0 when divided by 2.',
    explanation: 'num % 2 == 0 checks whether dividing by 2 has zero remainder.'
  },
  {
    id: 'l4_p3',
    level: 4,
    number: 3,
    difficulty: 'Medium',
    type: 'predict',
    prompt: 'What does this if-else ladder print when marks = 68?',
    code: 'int marks = 68;\nif (marks >= 75) {\n    cout << "Grade A";\n} else if (marks >= 50) {\n    cout << "Grade B";\n} else {\n    cout << "Fail";\n}',
    output: 'Grade B',
    hint: 'Check top to bottom and stop at the first True condition.',
    explanation: '68 >= 75 is False; 68 >= 50 is True, so it prints "Grade B" and skips else.'
  },
  {
    id: 'l4_p4',
    level: 4,
    number: 4,
    difficulty: 'Medium',
    type: 'fix',
    prompt: 'Look closely at line 2! Even though marks = 20, this prints "Pass"! Fix line 2:',
    code: 'int marks = 20;\nif (marks >= 40);\n{\n    cout << "Pass";\n}',
    accepted: ['if (marks >= 40)', 'if(marks>=40)', 'if (marks >= 40) {'],
    hint: 'There is a sneaky semicolon right after the parentheses.',
    explanation: 'Removing the semicolon after if (marks >= 40) attaches the { ... } block properly to the condition.'
  },
  {
    id: 'l4_p5',
    level: 4,
    number: 5,
    difficulty: 'Difficult',
    type: 'write',
    prompt: 'Write a complete C++ program that reads two numbers a and b, and uses if / else if / else to print which is larger, or "Equal" if both are the same.',
    must: ['#include\\s*<iostream>', 'int\\s+main\\s*\\(', 'cin\\s*>>', '\\bif\\s*\\(', 'else\\s+if\\s*\\(', '\\belse\\b', 'cout\\s*<<'],
    hint: 'Check if (a > b), then else if (b > a), then else for when they are equal.',
    explanation: 'A 3-branch else-if ladder handles a > b, b > a, and the equality tie cleanly.'
  },
  {
    id: 'l4_p6',
    level: 4,
    number: 6,
    difficulty: 'Difficult',
    type: 'write',
    prompt: 'Write a complete C++ program that reads two subject marks a and b via cin and uses logical AND (&&) to print "Pass" only if BOTH marks are >= 40, otherwise "Fail".',
    must: ['#include\\s*<iostream>', 'int\\s+main\\s*\\(', 'cin\\s*>>', '&&', '>=\\s*40', '\\belse\\b', 'cout\\s*<<'],
    hint: 'Use if (a >= 40 && b >= 40) { cout << "Pass"; } else { cout << "Fail"; }.',
    explanation: 'Logical AND (&&) requires both conditions to be true before printing "Pass".'
  },

  // ================= LEVEL 5: Introduction to FOR Loops =================
  {
    id: 'l5_p1',
    level: 5,
    number: 1,
    difficulty: 'Easy',
    type: 'mc',
    prompt: 'In for (int i = 1; i <= 5; i++), which part runs ONLY ONCE at the very beginning?',
    choices: ['i <= 5', 'i++', 'int i = 1', 'The cout inside { }'],
    answer: 2,
    hint: 'Think of initialization — setting up the counter before round 1.',
    explanation: 'Initialization (int i = 1) executes once when the loop begins.'
  },
  {
    id: 'l5_p2',
    level: 5,
    number: 2,
    difficulty: 'Easy',
    type: 'fill',
    prompt: 'Fill in the update part so this loop counts DOWN from 10 to 1:',
    code: 'for (int i = 10; i >= 1; ___) {\n    cout << i << " ";\n}',
    accepted: ['i--', '--i', 'i = i - 1', 'i-=1'],
    hint: 'Subtract 1 each round instead of adding 1.',
    explanation: 'i-- decreases i by 1 on each iteration so the loop moves from 10 down toward 1.'
  },
  {
    id: 'l5_p3',
    level: 5,
    number: 3,
    difficulty: 'Medium',
    type: 'predict',
    prompt: 'Trace this loop carefully and write the exact output:',
    code: 'for (int i = 2; i <= 10; i = i + 2) {\n    cout << i << " ";\n}',
    output: '2 4 6 8 10',
    hint: 'Start at 2 and add 2 each time while i <= 10.',
    explanation: 'i takes values 2, 4, 6, 8, 10, then reaches 12 and stops.'
  },
  {
    id: 'l5_p4',
    level: 5,
    number: 4,
    difficulty: 'Medium',
    type: 'fix',
    prompt: 'Why does sum from 1 to 5 fail to start cleanly? Fix line 1 (declaration):',
    code: 'int sum;\nfor (int i = 1; i <= 5; i++) {\n    sum = sum + i;\n}\ncout << sum;',
    accepted: ['int sum = 0;', 'int sum=0;', 'int sum = 0'],
    hint: 'An uninitialized variable holds random garbage memory!',
    explanation: 'Always initialize sum = 0 before accumulating inside a loop.'
  },
  {
    id: 'l5_p5',
    level: 5,
    number: 5,
    difficulty: 'Difficult',
    type: 'write',
    practicalExerciseId: 'ex6',
    prompt: 'Core Exercises #6 & #7: Write a complete C++ program using a for loop to print numbers from 1 to 10 OR print the multiplication table of n (1 to 10).',
    must: ['#include\\s*<iostream>', 'int\\s+main\\s*\\(', '\\bfor\\s*\\(', '<=|<=\\s*10', 'cout\\s*<<', 'return\\s+0\\s*;'],
    hint: 'Use for (int i = 1; i <= 10; i++) { cout << ... << endl; }.',
    explanation: 'for (int i = 1; i <= 10; i++) repeats cleanly from 1 to 10.'
  },
  {
    id: 'l5_p6',
    level: 5,
    number: 6,
    difficulty: 'Difficult',
    type: 'predict',
    prompt: 'Trace the accumulator s step by step and write the final printed number:',
    code: 'int s = 0;\nfor (int i = 1; i <= 4; i++) {\n    s = s + i * 2;\n}\ncout << s;',
    output: '20',
    hint: 'Add 2, then 4, then 6, then 8 into s.',
    explanation: 's becomes 0 + 2 + 4 + 6 + 8 = 20.'
  },

  // ================= LEVEL 6: Simple Programs Using Loops =================
  {
    id: 'l6_p1',
    level: 6,
    number: 1,
    difficulty: 'Easy',
    type: 'mc',
    prompt: 'How many times does for (int i = 1; i < 5; i++) run its body?',
    choices: ['5 times (1, 2, 3, 4, 5)', '4 times (1, 2, 3, 4)', '3 times (2, 3, 4)', 'Forever'],
    answer: 1,
    hint: 'Look carefully at < vs <=: 5 < 5 is False!',
    explanation: 'i runs for 1, 2, 3, 4. When i reaches 5, 5 < 5 is False so the loop stops.'
  },
  {
    id: 'l6_p2',
    level: 6,
    number: 2,
    difficulty: 'Easy',
    type: 'predict',
    prompt: 'Predict the exact output of this loop:',
    code: 'for (int i = 1; i <= 6; i++) {\n    if (i % 2 != 0) {\n        cout << i << " ";\n    }\n}',
    output: '1 3 5',
    hint: 'Only numbers where remainder by 2 is NOT 0 are printed.',
    explanation: 'The if filters 1..6 and prints only the odd numbers: 1, 3, 5.'
  },
  {
    id: 'l6_p3',
    level: 6,
    number: 3,
    difficulty: 'Medium',
    type: 'predict',
    prompt: 'Dry-run trace this variable carefully! What number prints at the end?',
    code: 'int total = 1;\nfor (int i = 2; i <= 5; i++) {\n    if (i % 2 == 0) {\n        total = total + i;\n    }\n}\ncout << total;',
    output: '7',
    hint: 'total starts at 1, then adds only even numbers between 2 and 5.',
    explanation: 'Even i values are 2 and 4. total becomes 1 + 2 = 3, then 3 + 4 = 7.'
  },
  {
    id: 'l6_p4',
    level: 6,
    number: 4,
    difficulty: 'Medium',
    type: 'fill',
    prompt: 'Complete the condition to print numbers from 1 to N that are divisible by 3:',
    code: 'for (int i = 1; i <= n; i++) {\n    if (_________) cout << i << " ";\n}',
    accepted: ['i % 3 == 0', 'i%3==0', '(i % 3 == 0)'],
    hint: 'When divided by 3, the remainder must be 0.',
    explanation: 'i % 3 == 0 is True precisely when i is a multiple of 3.'
  },
  {
    id: 'l6_p5',
    level: 6,
    number: 5,
    difficulty: 'Difficult',
    type: 'write',
    prompt: 'Write a complete C++ program that reads N using cin, calculates the sum of the first N natural numbers (1 + 2 + ... + N) using a for loop, and prints the sum.',
    must: ['#include\\s*<iostream>', 'int\\s+main\\s*\\(', 'cin\\s*>>', 'sum\\s*=\\s*0', '\\bfor\\s*\\(', 'sum\\s*=', 'cout\\s*<<'],
    hint: 'Start sum = 0 before the loop, read n, loop i = 1..n adding sum = sum + i;, then print sum.',
    explanation: 'Initializing sum = 0 and adding i in a loop 1..N computes the total reliably for any N.'
  },
  {
    id: 'l6_p6',
    level: 6,
    number: 6,
    difficulty: 'Difficult',
    type: 'write',
    prompt: 'Write a complete C++ program that reads N via cin, counts how many even numbers exist from 1 to N using a for loop and if (i % 2 == 0), and prints the count.',
    must: ['#include\\s*<iostream>', 'int\\s+main\\s*\\(', 'cin\\s*>>', '\\bfor\\s*\\(', '%\\s*2', 'cout\\s*<<'],
    hint: 'Initialize int count = 0;, loop i = 1..n, and increment count++ whenever i % 2 == 0.',
    explanation: 'Combining a counter initialized to 0 with i % 2 == 0 counts every even value in 1..N.'
  },

  // ================= LEVEL 7: Basic Number Patterns =================
  {
    id: 'l7_p1',
    level: 7,
    number: 1,
    difficulty: 'Easy',
    type: 'mc',
    prompt: 'What rule generates the sequence 1 4 9 16 25 for i = 1 to 5?',
    choices: ['cout << i + 3;', 'cout << i * i;', 'cout << i * 2;', 'cout << 25 - i;'],
    answer: 1,
    hint: 'Compare step 3 (9) and step 4 (16) to i.',
    explanation: 'Each term is i * i (1×1, 2×2, 3×3, 4×4, 5×5).'
  },
  {
    id: 'l7_p2',
    level: 7,
    number: 2,
    difficulty: 'Easy',
    type: 'predict',
    prompt: 'What does this decreasing sequence loop print?',
    code: 'for (int i = 20; i >= 5; i = i - 5) {\n    cout << i << " ";\n}',
    output: '20 15 10 5',
    hint: 'Starts at 20 and subtracts 5 each round until below 5.',
    explanation: 'The loop prints 20, 15, 10, and 5.'
  },
  {
    id: 'l7_p3',
    level: 7,
    number: 3,
    difficulty: 'Medium',
    type: 'predict',
    prompt: 'Trace this nested loop carefully and write the exact 3 lines of output:',
    code: 'for (int row = 1; row <= 3; row++) {\n    for (int col = 1; col <= row; col++) {\n        cout << row;\n    }\n    cout << endl;\n}',
    output: '1\n22\n333',
    hint: 'Notice it prints row (not col!), repeated row times on each line.',
    explanation: 'Row 1 prints one 1, Row 2 prints two 2s (22), Row 3 prints three 3s (333).'
  },
  {
    id: 'l7_p4',
    level: 7,
    number: 4,
    difficulty: 'Medium',
    type: 'fix',
    prompt: 'This number triangle prints everything stuck onto one line! What line must be added right inside the outer loop after the inner loop finishes?',
    code: 'for (int r = 1; r <= 4; r++) {\n    for (int c = 1; c <= r; c++) {\n        cout << c << " ";\n    }\n    // MISSING LINE HERE\n}',
    accepted: ['cout << endl;', 'cout<<endl;', 'cout << "\\n";', 'cout<<"\\n";'],
    hint: 'You need to jump the cursor to a new line after each row finishes.',
    explanation: 'cout << endl; at the end of the outer loop puts every row onto its own line.'
  },
  {
    id: 'l7_p5',
    level: 7,
    number: 5,
    difficulty: 'Difficult',
    type: 'write',
    prompt: 'Write a complete C++ program using nested for loops to print the 4-row increasing number triangle (1 / 1 2 / 1 2 3 / 1 2 3 4).',
    must: ['#include\\s*<iostream>', 'int\\s+main\\s*\\(', 'for\\s*\\([^)]*\\)[\\s\\S]*for\\s*\\([^)]*\\)', 'cout\\s*<<', 'endl|\\\\n'],
    hint: 'Outer loop row = 1..4; inner loop col = 1..row printing col << " "; followed by cout << endl;.',
    explanation: 'Nested loops with inner bound <= outer counter create row-by-row counting triangles.'
  },
  {
    id: 'l7_p6',
    level: 7,
    number: 6,
    difficulty: 'Difficult',
    type: 'predict',
    prompt: 'Trace this inverted number triangle and write the exact 3 lines of output:',
    code: 'for (int r = 3; r >= 1; r--) {\n    for (int c = 1; c <= r; c++) {\n        cout << c;\n    }\n    cout << endl;\n}',
    output: '123\n12\n1',
    hint: 'Row 1 has r=3 (prints 123), row 2 has r=2, row 3 has r=1.',
    explanation: 'Outer loop counts 3 down to 1 while inner loop prints 1..r on each line.'
  },

  // ================= LEVEL 8: Basic Star Patterns =================
  {
    id: 'l8_p1',
    level: 8,
    number: 1,
    difficulty: 'Easy',
    type: 'mc',
    prompt: 'In nested loops for a grid, what does the OUTER loop usually control?',
    choices: ['Rows (moving down line by line)', 'Printing individual spaces only', 'Checking even numbers', 'Clearing the screen'],
    answer: 0,
    hint: 'Think of the hour hand moving once per completed row.',
    explanation: 'The outer loop selects each row; the inner loop prints all columns across that row.'
  },
  {
    id: 'l8_p2',
    level: 8,
    number: 2,
    difficulty: 'Easy',
    type: 'predict',
    prompt: 'Predict the exact 2D grid printed by this program:',
    code: 'for (int r = 1; r <= 2; r++) {\n    for (int c = 1; c <= 4; c++) {\n        cout << "*";\n    }\n    cout << endl;\n}',
    output: '****\n****',
    hint: '2 rows, 4 stars in each row.',
    explanation: 'Outer loop runs 2 times; inner loop prints 4 stars per line.'
  },
  {
    id: 'l8_p3',
    level: 8,
    number: 3,
    difficulty: 'Medium',
    type: 'fill',
    prompt: 'For a centered star pyramid of n = 4 rows (Row 1 has 1 star, Row 2 has 3 stars, Row 3 has 5, Row 4 has 7), what formula counts stars on row r?',
    code: 'for (int st = 1; st <= __________; st++) cout << "*";',
    accepted: ['2 * r - 1', '2*r-1', '2 * row - 1', '2*row-1', '(2 * r) - 1'],
    hint: 'Plug in r=1 -> 1, r=2 -> 3, r=3 -> 5, r=4 -> 7.',
    explanation: '2 * r - 1 produces the odd star counts 1, 3, 5, 7.'
  },
  {
    id: 'l8_p4',
    level: 8,
    number: 4,
    difficulty: 'Medium',
    type: 'predict',
    prompt: 'Predict the exact decreasing star triangle output:',
    code: 'for (int r = 4; r >= 1; r--) {\n    for (int c = 1; c <= r; c++) {\n        cout << "*";\n    }\n    cout << endl;\n}',
    output: '****\n***\n**\n*',
    hint: 'Row starts at 4 stars and drops by 1 star each line.',
    explanation: 'Outer countdown r = 4, 3, 2, 1 produces 4, 3, 2, and 1 stars per row.'
  },
  {
    id: 'l8_p5',
    level: 8,
    number: 5,
    difficulty: 'Difficult',
    type: 'write',
    practicalExerciseId: 'ex8',
    prompt: 'Core Exercise #8: Write a complete C++ program using nested for loops to print a star pattern (for example, a 4-row right triangle or pyramid of *).',
    must: ['#include\\s*<iostream>', 'int\\s+main\\s*\\(', 'for\\s*\\([^)]*\\)[\\s\\S]*for\\s*\\([^)]*\\)', '\\*', 'cout\\s*<<', 'endl|\\\\n'],
    hint: 'Use an outer loop for rows and inner loop(s) for spaces/stars ending each row with cout << endl;.',
    explanation: 'Nested loops control row count in the outer loop and star/space count per line inside.'
  },
  {
    id: 'l8_p6',
    level: 8,
    number: 6,
    difficulty: 'Difficult',
    type: 'write',
    prompt: 'Write a complete C++ program using nested for loops to print an inverted 4-row star triangle (**** / *** / ** / *).',
    must: ['#include\\s*<iostream>', 'int\\s+main\\s*\\(', 'for\\s*\\([^)]*\\)[\\s\\S]*for\\s*\\([^)]*\\)', '\\*', 'cout\\s*<<', 'endl|\\\\n'],
    hint: 'Outer loop r = 4 down to 1 (r--), inner loop c = 1 to r printing "*".',
    explanation: 'Counting the outer loop down from 4 to 1 shrinks each row by one star.'
  },

  // ================= LEVEL 9: Logical Thinking & Problem-Solving =================
  {
    id: 'l9_p1',
    level: 9,
    number: 1,
    difficulty: 'Easy',
    type: 'mc',
    prompt: 'Before typing any C++ code for a new problem, what is the FIRST step?',
    choices: [
      'Type #include <iostream> and guess a loop',
      'Read the problem carefully, identify required inputs and expected output, and write steps on paper',
      'Copy code from an unrelated program'
    ],
    answer: 1,
    hint: 'Understand the goal and plan an algorithm before coding.',
    explanation: 'Strong problem-solvers identify inputs, outputs, and logical steps before writing syntax.'
  },
  {
    id: 'l9_p2',
    level: 9,
    number: 2,
    difficulty: 'Easy',
    type: 'predict',
    prompt: 'Logic Puzzle (No code): A snail sits in a 10m well. Each day it climbs 3m up and each night slips 2m down. On which day number does it reach the top (10m)?',
    code: '// Type only the day number (for example: 5)',
    output: '8',
    hint: 'Check where the snail is after 7 full days & nights (7m), then watch Day 8 morning!',
    explanation: 'After 7 cycles it reaches 7m. On Day 8 it climbs +3m to hit 10m before nightfall, so it escapes on Day 8!'
  },
  {
    id: 'l9_p3',
    level: 9,
    number: 3,
    difficulty: 'Medium',
    type: 'fix',
    prompt: 'Reasoning bug! Your friend wants to swap variables a and b, and writes a = b; b = a; which destroys a! Write the 3 correct swap lines using a third variable temp:',
    code: 'int a = 5, b = 9, temp;\n// Write the 3 lines to swap a and b using temp',
    accepted: ['temp = a; a = b; b = temp;', 'temp=a;a=b;b=temp;', 'temp = b; b = a; a = temp;'],
    hint: 'First save a safely into temp, then overwrite a with b, then move temp into b.',
    explanation: 'Saving a into temp prevents losing its value before assigning b into a.'
  },
  {
    id: 'l9_p4',
    level: 9,
    number: 4,
    difficulty: 'Medium',
    type: 'mc',
    prompt: 'Suppose a = 10, b = 10, c = 5. What happens if you write if (a > b && a > c) ... else if (b > a && b > c) ... else cout << c;?',
    choices: [
      'It correctly prints 10',
      'Both > checks fail on ties (10 > 10 is False!), so it wrongly falls into else and prints 5',
      'It fails to compile'
    ],
    answer: 1,
    hint: 'Is 10 strictly greater than 10?',
    explanation: 'Strict > fails when two largest numbers tie! Use >= to handle equal values cleanly.'
  },
  {
    id: 'l9_p5',
    level: 9,
    number: 5,
    difficulty: 'Difficult',
    type: 'write',
    prompt: 'Write a complete C++ program that checks whether an input integer n is Prime or Not Prime (hint: count how many divisors i from 1 to n leave n % i == 0; prime numbers have factors == 2).',
    must: ['#include\\s*<iostream>', 'int\\s+main\\s*\\(', 'cin\\s*>>', '\\bfor\\s*\\(', '%', '==\\s*0', 'cout\\s*<<'],
    hint: 'Loop i from 1 to n, increment factors when n % i == 0, then check if (factors == 2).',
    explanation: 'Counting exact divisors handles edge cases like n = 1 cleanly because 1 has only 1 factor, not 2.'
  },
  {
    id: 'l9_p6',
    level: 9,
    number: 6,
    difficulty: 'Difficult',
    type: 'predict',
    prompt: 'Trace this digit-sum algorithm carefully and write the final output:',
    code: 'int n = 253, s = 0;\nfor (; n > 0; n = n / 10) {\n    s = s + (n % 10);\n}\ncout << s;',
    output: '10',
    hint: 'Extract last digits one by one: 3, then 5, then 2.',
    explanation: 'n % 10 extracts 3 + 5 + 2 = 10 as n shrinks 253 -> 25 -> 2 -> 0.'
  },

  // ================= LEVEL 10: Revision, Debugging & Program Explanation =================
  {
    id: 'l10_p1',
    level: 10,
    number: 1,
    difficulty: 'Easy',
    type: 'mc',
    prompt: 'Which loop prints the output 5 10 15 20?',
    choices: [
      'for (int i = 5; i <= 20; i++) cout << i << " ";',
      'for (int i = 5; i <= 20; i = i + 5) cout << i << " ";',
      'for (int i = 1; i <= 4; i++) cout << i << " ";'
    ],
    answer: 1,
    hint: 'Notice each step jumps by +5.',
    explanation: 'Starting at 5 with step i = i + 5 prints 5, 10, 15, 20.'
  },
  {
    id: 'l10_p2',
    level: 10,
    number: 2,
    difficulty: 'Easy',
    type: 'predict',
    prompt: 'Predict the output of this variable update sequence:',
    code: 'int x = 4;\nx = x + 3;\nx = x * 2;\ncout << x;',
    output: '14',
    hint: 'Evaluate top to bottom: first +3, then multiply new x by 2.',
    explanation: 'x becomes 4 + 3 = 7, then 7 * 2 = 14.'
  },
  {
    id: 'l10_p3',
    level: 10,
    number: 3,
    difficulty: 'Medium',
    type: 'predict',
    prompt: 'Trace this nested counter carefully! What single integer prints at the end?',
    code: 'int count = 0;\nfor (int i = 1; i <= 3; i++) {\n    for (int j = 1; j <= i; j++) {\n        count++;\n    }\n}\ncout << count;',
    output: '6',
    hint: 'Count how many times inner loop runs when i=1 (1 time), i=2 (2 times), i=3 (3 times).',
    explanation: 'Inner loop runs 1 + 2 + 3 = 6 times, so count equals 6.'
  },
  {
    id: 'l10_p4',
    level: 10,
    number: 4,
    difficulty: 'Medium',
    type: 'fix',
    prompt: 'Spot the logic bug in computing factorial of 4! Initializing fact = 0 makes every product zero. Write the corrected line 1:',
    code: 'int n = 4, fact = 0;\nfor (int i = 1; i <= n; i++) fact = fact * i;\ncout << fact;',
    accepted: ['int n = 4, fact = 1;', 'int fact = 1;', 'fact = 1;', 'int n=4,fact=1;'],
    hint: 'What starting number does multiplication keep unchanged (identity)?',
    explanation: 'Multiplication accumulators must start at 1 (1 * 1 * 2 * 3 * 4 = 24), never 0.'
  },
  {
    id: 'l10_p5',
    level: 10,
    number: 5,
    difficulty: 'Difficult',
    type: 'write',
    prompt: 'Final Quest Challenge: Write a complete C++ program that reads a positive integer n (e.g. 1234) and counts its digits (using a for loop dividing n = n / 10 while n > 0) or computes factorial n! cleanly.',
    must: ['#include\\s*<iostream>', 'int\\s+main\\s*\\(', 'cin\\s*>>', '\\bfor\\s*\\(', 'cout\\s*<<', 'return\\s+0\\s*;'],
    hint: 'Use a for loop with cin >> n;, update counter or product inside { }, and print the answer with cout.',
    explanation: 'Combining input, a well-bounded for loop, and clean output shows complete mastery of beginner C++!'
  },
  {
    id: 'l10_p6',
    level: 10,
    number: 6,
    difficulty: 'Difficult',
    type: 'write',
    prompt: 'Write a complete C++ program that reads a positive integer n via cin and reverses its digits (e.g. 123 becomes 321) using % 10 and / 10 inside a for loop.',
    must: ['#include\\s*<iostream>', 'int\\s+main\\s*\\(', 'cin\\s*>>', '\\bfor\\s*\\(', '%\\s*10', '/\\s*10', 'cout\\s*<<'],
    hint: 'Initialize int rev = 0; and loop while n > 0: rev = rev * 10 + (n % 10); and n = n / 10;.',
    explanation: 'Shifting rev by * 10 and appending n % 10 reverses any positive integer.'
  }
];

module.exports = { PROBLEMS };
