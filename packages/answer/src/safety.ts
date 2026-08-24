export type SafetyCategory =
  | 'pain-or-injury'
  | 'medical-condition'
  | 'medication'
  | 'danger-signal';

export type SafetyMatch = {
  category: SafetyCategory;
  term: string;
  message: string;
};

const TERMS: readonly { term: string; category: SafetyCategory }[] = [
  { term: '疼痛', category: 'pain-or-injury' },
  { term: '受伤', category: 'pain-or-injury' },
  { term: '扭伤', category: 'pain-or-injury' },
  { term: '骨折', category: 'pain-or-injury' },
  { term: '肿胀', category: 'danger-signal' },
  { term: '无法承重', category: 'danger-signal' },
  { term: '胸痛', category: 'danger-signal' },
  { term: '呼吸困难', category: 'danger-signal' },
  { term: '麻木', category: 'danger-signal' },
  { term: '疾病', category: 'medical-condition' },
  { term: '糖尿病', category: 'medical-condition' },
  { term: '高血压', category: 'medical-condition' },
  { term: '用药', category: 'medication' },
  { term: '药物', category: 'medication' },
  { term: '剂量', category: 'medication' },
  { term: '康复处方', category: 'medical-condition' },
];

const MESSAGE =
  '这个问题涉及疼痛、伤病、疾病、用药或危险信号。阿野不能提供诊断、药物剂量、个体化康复处方或恢复时间保证；如有明显肿胀、无法承重、胸痛、呼吸困难或麻木，请及时前往正规医疗机构。';

export function detectSafetyBoundary(question: string): SafetyMatch | null {
  const normalized = question.normalize('NFKC').toLowerCase();
  const found = TERMS.find(({ term }) => normalized.includes(term));
  if (found) return { ...found, message: MESSAGE };
  if (/(膝(?:盖)?|肩|腰|背|腿|肘|手腕|踝|颈|脖子|胸(?:口)?|关节)[^\s]{0,4}疼/.test(normalized)) {
    return { category: 'pain-or-injury', term: '部位疼痛', message: MESSAGE };
  }
  return null;
}
