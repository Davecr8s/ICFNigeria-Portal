/**
 * The people who lead ICF Nigeria, as published on icfnigeria.org/leadership and confirmed as current on 28 December
 * 2026 by the product lead, who also reported that each agreed to portrait and profile. No terms of office are
 * published, so none are shown. Profiles are the words of the chapter's own pages, shortened by whole sentences and in
 * British spelling. For a new board, change this list and the portraits in `public/images/leaders`.
 */
export type Leader = {
  /** Also the name of the portrait. */
  id: string;
  name: string;
  /** Only an ICF credential that the chapter publishes. */
  credential?: 'ACC' | 'PCC' | 'MCC';
  office: string;
  profile?: string[];
};

export const leaders: { id: string; heading: string; people: Leader[] }[] = [
  {
    id: 'trustees',
    heading: 'Board of Trustees',
    people: [
      {
        id: 'ajibola-ponnle',
        name: 'Ajibola Ponnle',
        credential: 'PCC',
        office: 'Trustee',
        profile: [
          'Ajibola Ponnle, PCC, is an executive coach and organisational psychologist with over 30 years of leadership experience across the private and public sectors. She is widely recognised as a pioneer of professional coaching in Nigeria and Africa, the founding President of the ICF Nigeria Charter, and the first to formally introduce executive coaching into the Lagos State Government.',
          'Her coaching work focuses on leadership effectiveness, systemic transformation, and human-centred change in complex organisations.',
        ],
      },
      {
        id: 'habiba-balogun',
        name: 'Habiba Balogun',
        office: 'Trustee',
        profile: [
          'Habiba Balogun, an ICF Certified Coach, NLP practitioner, and organisation effectiveness consultant, integrates over 28 years of worldwide experience. As a transformative strategist, and learning & development specialist, she empowers executives and organisations to achieve their potential.',
          'A multilingual leader committed to fostering positive change, she mentors individuals and teams to unlock sustainable growth and performance.',
        ],
      },
      { id: 'titilayo-akisanya', name: 'Titilayo Akisanya', office: 'Trustee' },
      { id: 'dudun-peterside', name: 'Dudun Peterside', office: 'Trustee' },
      { id: 'martins-adeboye', name: 'Martins Adeboye', office: 'Trustee' },
    ],
  },
  {
    id: 'executive',
    heading: 'Executive leadership',
    people: [
      {
        id: 'charles-okeibunor',
        name: 'Charles Okeibunor',
        credential: 'PCC',
        office: 'President',
        profile: [
          'I’m Charles, a Lawyer, Mediator, Negotiator, Executive Coach and Workplace Transformation Expert with 18 years of helping global organisations build high-performance cultures. I design strategies that strengthen trust, boost productivity, elevate leadership and increase workplace happiness.',
          'My work spans Africa, Europe, Australia and North America.',
        ],
      },
      {
        id: 'ekhoe-ame-ogie',
        name: 'Ekhoe Ame-Ogie',
        credential: 'PCC',
        office: 'Vice-President',
        profile: [
          'Ekhoe Ame-Ogie, PCC, is a Masterful Executive Coach and the founder of UthrivebyameO Coaching Practice. With a philosophy rooted in leading with soul, she partners with senior leaders to unlock their “Inner Lead,” blending deep empathy with organisational insight to drive transformative growth.',
          'As the HR Leader for Deloitte West Africa, Ekhoe brings a unique boardroom perspective to her coaching.',
        ],
      },
      {
        id: 'nkiru-adekoya',
        name: 'Nkiru Adekoya',
        office: 'Secretary',
        profile: [
          'Nkiru Adekoya, Founder of Mind Matters Coaching, is a seasoned executive with over 20 years’ experience in finance, entrepreneurship and coaching.',
          'A certified Life Coach and Systemic Team Coaching Practitioner, she now develops leaders, individuals, and teams across sectors.',
        ],
      },
    ],
  },
  {
    id: 'directors',
    heading: 'Directors',
    people: [
      {
        id: 'femi-odelusi',
        name: 'Femi Odelusi',
        credential: 'PCC',
        office: 'Director of Education & Credentialing Support',
        profile: [
          'An executive and leadership coach with over 25 years’ experience in leadership development, organisational transformation, and business agility across global organisations.',
          'He is an ICF Assessor for Level 1 and Level 2 programmes and a Faculty member for multiple ICF-accredited training providers. His coaching approach is strengths-based, human-centred, and pragmatic, blending empathy, emotional intelligence, and strategic insight.',
        ],
      },
      {
        id: 'patrenia-werts-onuoha',
        name: 'Patrenia Werts Onuoha',
        office: 'Director of Marketing & Communications',
        profile: [
          'Patrenia Werts Onuoha is the CEO of Resilience Resources for Life, LLC, with over 30 years of global, cross-industry leadership in operations, strategy, coaching, and transformation.',
          'A global citizen from North Carolina, USA, she has lived and worked in Nigeria for over 20 years.',
        ],
      },
      {
        id: 'gloria-hauwa-gbemudu',
        name: 'Gloria Hauwa Gbemudu',
        credential: 'PCC',
        office: 'Director of Memberships',
        profile: [
          'Gloria works with blue-chip organisations and individual leaders to clarify goals, close development gaps, and perform effectively. Her niche supports transitioning women in mid- to senior-level roles to navigate pressure with clarity, grounded confidence, and decisive leadership.',
        ],
      },
      {
        id: 'tina-udoji',
        name: 'Dr. Tina Udoji',
        credential: 'PCC',
        office: 'Director of Finance',
        profile: [
          'Dr Tina Udoji, PCC is a Professional Certified Coach with the International Coaching Federation (ICF), a certified Master Life Coach, and a Positive Psychology Practitioner. She holds a Ph.D. in Education and has over three decades of experience in education leadership, organisational development, and capacity building across schools and institutions.',
        ],
      },
      {
        id: 'taiwo-abatan',
        name: 'Taiwo Abatan',
        office: 'Director of Programs',
        profile: [
          'Taiwo Abatan is a certified Life Coach and Human Resources professional passionate about helping individuals live and lead with clarity, confidence and purpose.',
          'She specialises in supporting professionals, leaders and women navigating career transitions, personal growth and life realignment, guiding them to break limitations, build resilience and achieve meaningful success.',
        ],
      },
      { id: 'anant-rao', name: 'Anant Rao', office: 'Director of Partnerships' },
    ],
  },
];
