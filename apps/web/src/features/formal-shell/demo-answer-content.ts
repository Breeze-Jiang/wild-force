import type {
  DemoAnswerBlock,
  DemoSource,
} from '@wild-force/contracts/demo-chat';

export const DEMO_ANSWER_BLOCKS = [
  {
    id: 'conclusion',
    kind: 'lead',
    paragraphs: [
      '大多数健康成年新手可以从每周 2–3 次全身力量训练开始。这通常足以让主要肌群得到规律刺激，也为恢复和动作学习留出空间。',
      '世界卫生组织给成年人的一般健康建议包含每周至少 2 天的主要肌群强化活动。美国运动医学会针对健康成年人的力量训练进阶建议，则把新手全身训练频率放在每周 2–3 天。这里的 2–3 次是便于开始和观察恢复的范围，不是对每个人都必须执行的固定处方。',
    ],
    bullets: [],
  },
  {
    id: 'getting-started',
    kind: 'section',
    title: '怎么开始',
    paragraphs: [],
    bullets: [
      '如果此前没有规律训练，先从每周 2 次开始，比直接安排很多天更容易观察身体反应。',
      '将两次全身训练错开安排，例如不要连续两天重复同样的高强度全身训练。',
      '每次先覆盖主要动作类型并使用自己能够稳定控制的训练量，优先学习动作和形成习惯。',
      '记录下一次训练前的疲劳、酸痛、睡眠和动作稳定性，再决定是否增加训练。',
    ],
  },
  {
    id: 'adjustment',
    kind: 'boundary',
    title: '什么时候调整',
    paragraphs: [
      '这是面向健康成年新手的一般信息，不是个体化训练计划。已经存在疼痛、受伤、疾病或医生限制时，应先依据专业医疗意见决定是否训练。',
    ],
    bullets: [
      '如果疲劳或酸痛持续影响下一次训练、动作明显变差，先减少单次训练量或回到每周 2 次。',
      '如果连续一段时间恢复稳定、动作可控且日程允许，可以先小幅增加训练量，或再尝试每周第 3 次。',
      '增加频率不是唯一进步方式；动作质量、逐步增加的训练刺激和持续执行同样重要。',
    ],
  },
] satisfies [DemoAnswerBlock, DemoAnswerBlock, DemoAnswerBlock];

export const DEMO_SOURCES = [
  {
    id: 'who-2020',
    institution: 'World Health Organization',
    title: 'WHO guidelines on physical activity and sedentary behaviour',
    publication: '25 November 2020',
    sourceType: 'public-health guideline',
    url: 'https://www.who.int/publications/i/item/9789240015128',
    identifier: 'ISBN 9789240015128',
    supportedClaim:
      '成年人一般健康建议包含每周至少两天、涉及主要肌群的肌肉强化活动。',
  },
  {
    id: 'acsm-2009',
    institution: 'American College of Sports Medicine',
    title:
      'American College of Sports Medicine position stand. Progression models in resistance training for healthy adults.',
    publication:
      'Medicine and Science in Sports and Exercise 41(3), 687–708 · 2009 Mar',
    sourceType: 'practice guideline / position stand / review',
    url: 'https://pubmed.ncbi.nlm.nih.gov/19204579/',
    identifier: 'PubMed 19204579 · DOI 10.1249/MSS.0b013e3181915670',
    supportedClaim:
      '健康成年新手可采用每周 2–3 天的全身抗阻训练频率。',
  },
] satisfies [DemoSource, DemoSource];
