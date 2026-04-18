const ADJECTIVES = [
  "Happy", "Clever", "Brave", "Sunny", "Lucky", "Witty", "Jolly", "Mighty",
  "Swift", "Cosmic", "Funky", "Groovy", "Quirky", "Snappy", "Zesty", "Breezy",
  "Cheery", "Dapper", "Epic", "Fuzzy", "Glowing", "Honest", "Jazzy", "Kind",
  "Loyal", "Merry", "Nifty", "Plucky", "Quick", "Royal", "Spicy", "Tidy",
];

const ANIMALS = [
  "Panda", "Fox", "Otter", "Koala", "Tiger", "Bear", "Lion", "Wolf",
  "Eagle", "Rabbit", "Dolphin", "Hedgehog", "Penguin", "Squirrel", "Owl", "Hawk",
  "Lynx", "Beaver", "Badger", "Falcon", "Raccoon", "Moose", "Seal", "Whale",
  "Sparrow", "Robin", "Turtle", "Llama", "Goose", "Crab", "Bee", "Cat",
];

export function generateFunnyName(): string {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const animal = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
  const num = Math.floor(Math.random() * 99) + 1;
  return `${adj}${animal}${num}`;
}
