interface QuestionContent {
  type: 'MCQ' | 'SHORT' | 'WRITING';
  stem: string;
  difficulty: number;
  options?: string[];
  correctOption?: number;
  referenceAnswer?: string;
  rubric?: { criterion: string; maxPoints: number }[];
}

function choice(
  stem: string,
  options: [string, string, string, string],
  correctOption: number,
): QuestionContent {
  return { type: 'MCQ', difficulty: 2, stem, options, correctOption };
}

function written(
  type: 'SHORT' | 'WRITING',
  stem: string,
  referenceAnswer: string,
  ...criteria: string[]
): QuestionContent {
  return {
    type,
    difficulty: type === 'SHORT' ? 3 : 4,
    stem,
    referenceAnswer,
    rubric: criteria.map((criterion) => ({ criterion, maxPoints: 2 })),
  };
}

export const DEMO_QUESTIONS: Readonly<
  Record<string, readonly QuestionContent[]>
> = {
  Photosynthesis: [
    choice(
      'What pigment helps a leaf absorb light?',
      ['Starch', 'Chlorophyll', 'Glucose', 'Cellulose'],
      1,
    ),
    choice(
      'Which sugar is made during photosynthesis?',
      ['Sucrose', 'Lactose', 'Fructose', 'Glucose'],
      3,
    ),
    written(
      'SHORT',
      'How does carbon dioxide enter most leaves?',
      'Carbon dioxide diffuses into a leaf through small pores called stomata.',
      'Names stomata',
      'Describes diffusion into the leaf',
    ),
    written(
      'WRITING',
      'Explain why a bean seedling on a shaded windowsill may make less sugar than one in direct light.',
      'The shaded leaves receive less light energy. With less light available for photosynthesis, they can produce less glucose when other conditions are alike.',
      'Compares the light available to the leaves',
      'Connects light energy to glucose production',
    ),
  ],
  Respiration: [
    choice(
      'Where does most aerobic respiration take place in a plant cell?',
      ['Cell wall', 'Vacuole', 'Mitochondria', 'Nucleus'],
      2,
    ),
    choice(
      'Which gas is needed for aerobic respiration?',
      ['Oxygen', 'Nitrogen', 'Hydrogen', 'Helium'],
      0,
    ),
    written(
      'SHORT',
      'Why do muscle cells need more energy during a sprint?',
      'Muscle cells contract more often and more forcefully. They need more energy from respiration to sustain these contractions.',
      'Connects exercise to muscle contraction',
      'Identifies respiration as the energy source',
    ),
    written(
      'WRITING',
      'Compare respiration in a leaf during the day and at night.',
      'The leaf respires both day and night. During daylight it can also photosynthesise, but the absence of light stops photosynthesis at night.',
      'Explains that respiration continues day and night',
      'Distinguishes respiration from photosynthesis',
    ),
  ],
  'Food chains': [
    choice(
      'Which organism is the producer in grass → rabbit → fox?',
      ['Rabbit', 'Fox', 'Grass', 'All three'],
      2,
    ),
    choice(
      'What does an arrow in a food chain show?',
      [
        'The direction of energy transfer',
        'The age of each organism',
        'The size of each organism',
        'The direction of motion',
      ],
      0,
    ),
    written(
      'SHORT',
      'Why are fungi important in a woodland food web?',
      'Many fungi decompose dead matter and return nutrients to the soil for producers to use.',
      'Identifies decomposition',
      'Explains how nutrients are reused',
    ),
    written(
      'WRITING',
      'Predict how fewer caterpillars could affect oak leaves and birds that eat caterpillars.',
      'Fewer caterpillars may leave more oak leaves uneaten. Birds that rely on caterpillars would have less food available.',
      'Explains the effect on oak leaves',
      'Explains the effect on birds',
    ),
  ],
  'Paragraph structure': [
    choice(
      'What is the main purpose of a topic sentence?',
      [
        'End an argument',
        'Name the source',
        'Repeat a quotation',
        'Introduce the central idea',
      ],
      3,
    ),
    choice(
      'Which transition usually introduces an example?',
      ['However', 'For instance', 'Therefore', 'Meanwhile'],
      1,
    ),
    written(
      'SHORT',
      'What should a writer do after quoting evidence in a paragraph?',
      'The writer should explain what the evidence shows and connect it to the paragraph’s claim.',
      'Interprets the evidence',
      'Connects it to the claim',
    ),
    written(
      'WRITING',
      'Write a paragraph explaining one benefit of a quiet study space.',
      'A quiet study space helps learners concentrate. For example, fewer interruptions make it easier to follow the steps of a difficult maths problem. Keeping a study area quiet can make practice more productive.',
      'Uses a topic sentence about one benefit',
      'Supports the benefit with a relevant example',
      'Connects the example to the main idea',
    ),
  ],
  'Persuasive writing': [
    choice(
      'What is a counterargument in persuasive writing?',
      [
        'A view that challenges the claim',
        'The opening hook',
        'A quotation from the writer',
        'A repeated topic sentence',
      ],
      0,
    ),
    choice(
      'Which evidence best supports a proposal for a bike rack at school?',
      [
        'The colour of the school walls',
        'A guess about another town',
        'A count of pupils who cycle to school',
        'The date of the next sports day',
      ],
      2,
    ),
    written(
      'SHORT',
      'Why should a persuasive writer consider the audience?',
      'Knowing the audience helps a writer choose evidence and language that address the readers’ needs and concerns.',
      'Connects audience to evidence or language choice',
      'Explains why the choice matters',
    ),
    written(
      'WRITING',
      'Make a case for a covered bike rack and respond to a concern about the cost.',
      'A covered rack would protect pupils’ bikes from rain and make cycling to school easier. A roof adds cost, but the school could start with a small shelter and expand it if more pupils cycle.',
      'States a clear claim with a supporting reason',
      'Acknowledges and answers the cost concern',
    ),
  ],
};
