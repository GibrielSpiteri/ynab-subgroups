// Used the first time the extension runs, and by "Reset to starter layout".
// Categories are matched by name; anything not listed stays directly under its group.
globalThis.YSG_STARTER = [
  ['Housing', ['Rent', 'Mortgage', 'Rent/Mortgage', 'Renters Insurance', 'Home Insurance']],
  ['Recurring Bills', ['Electric', 'Water', 'Internet', 'Utilities', 'Phone', 'Gym']],
  ['Groceries', ['Groceries']],
  ['Car', ['Car Insurance', 'Car Payment', 'Gas', 'Transportation', 'Maintenance', 'Auto Maintenance']],
  ['Health', ['Healthcare', 'Medical', 'Therapy']],
  ['Subscriptions', ['Subscriptions', 'YNAB', 'YNAB Subscription', 'Streaming', 'Music']],
  ['Unplanned Expenses', ['House Supplies', 'Home Maintenance', 'Repair', 'Registration', 'Vet Bill', 'Fees']],
  ['Fun', ['Dates', 'Dining Out', 'Entertainment', 'Hobbies']],
  ['Personal', ['Allowance', 'Clothing', 'Fitness', 'Education']],
  ['Travel', ['Travel', 'Vacation', 'Parking']],
];

// Goals for the main groups. Percentages of take-home pay are the ranges from
// Ramit Sethi's Conscious Spending Plan. Goals stay hidden until you enter your
// take-home pay in the panel. Pay and wealth are saved only in your browser:
// never write your own numbers in this file.
globalThis.YSG_GOALS = {
  takeHome: 0,
  wealth: 0,
  groups: {
    'Fixed Costs': { kind: 'limit', min: 50, max: 60 },
    'Investments': { kind: 'atleast', min: 10, max: 100 },
    'Savings Goals': { kind: 'atleast', min: 5, max: 10 },
    'Guilt-Free Spending': { kind: 'limit', min: 20, max: 35 },
  },
};
