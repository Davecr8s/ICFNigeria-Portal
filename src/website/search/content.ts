import { joinLink } from '@/app/join/join-link';
import { steps } from '@/app/joining-steps';
import { anchorOf, approvals, mayShow, type Approval, type LegalSection } from '@/app/legal';
import { privacy } from '@/app/privacy/words';
import { topics } from '@/app/support/answers';
import { terms } from '@/app/terms-and-conditions/words';
import type { Env } from '@/platform/config/env';
import { about } from '../about/words';
import { office } from '../contact/details';
import { albumPath, albums, galleryPath } from '../gallery/albums';
import { coachingWeek } from '../home/coaching-week-words';
import { impact, introduction } from '../home/words';
import { firstLists } from '../lists/registry';
import { leadersOf, partnersOf, productsOf, topicsOf } from '../lists/views';
import { howToJoin } from '../menu';
import { articlePath, newsPath, publishedArticles } from '../news/articles';
import type { Article } from '../news/types';
import { allOriginals, type AllWords } from '../pages/registry';
import { textsOf } from '../pages/rich';
import { ownPicture } from '../pictures/own';
import { productPath, shopPath } from '../shop/products';
import { email } from '../social';
import type { Entry } from './engine';

type Settings = Pick<
  Env,
  'APP_ENV' | 'JOIN_URL' | 'APPLICATIONS_MODE' | 'EVENTS_URL' | 'EVENTS_MODE'
>;

/** A page of the menu without approved words. Once it has them, give it its real text and drop the note. */
const inPreparation = (
  title: string,
  href: string,
  category: string,
  keywords?: string,
): Entry => ({
  title,
  href,
  category,
  keywords,
  summary: 'This page is being prepared. It opens once ICF Nigeria has approved what it says.',
  note: 'In preparation',
});

const wordsOf = (article: Article) =>
  article.body.flatMap((part) =>
    typeof part === 'string'
      ? [part]
      : 'list' in part
        ? part.list
        : ['heading' in part ? part.heading : part.quote],
  );

function legal(
  title: string,
  href: string,
  summary: string,
  keywords: string,
  sections: LegalSection[],
  approval: Approval,
  settings: Settings,
): Entry[] {
  if (!mayShow(settings, approval)) return [];
  const note = approval ? undefined : ('Draft' as const);
  return [
    { title, href, category: title, summary, keywords, note },
    ...sections.map((section): Entry => {
      const text = section.parts.flatMap((part) =>
        typeof part === 'string'
          ? [part]
          : 'list' in part
            ? part.list
            : [`To be decided: ${part.open}`],
      );
      return {
        title: section.title,
        href: `${href}#${anchorOf(section.title)}`,
        category: title,
        summary: text[0] ?? summary,
        text,
        note,
      };
    }),
  ];
}

/**
 * Everything that search may find, except public events. Only what is written here can ever be a result. Pages behind
 * the sign-in, records and files do not belong here, whoever is searching. `words` and `lists` are what the editable
 * pages and lists say now.
 */
export function publicContent(
  settings: Settings,
  words: AllWords = allOriginals(),
  lists = firstLists(),
): Entry[] {
  const { home, directory, contact, faqs } = words;
  const applying = settings.APPLICATIONS_MODE === 'open' || settings.JOIN_URL;
  const articles = publishedArticles(settings);
  const none = () => undefined;
  // Whether an added logo can be shown is not known here. Its name may be found all the same.
  const partners = partnersOf(
    lists.partners,
    (id) => ownPicture(id) ?? { id, src: '', width: 1, height: 1, description: '' },
    settings,
  );
  const leaders = leadersOf(lists.leaders, none);
  const products = productsOf(lists.products, none);
  return [
    {
      title: 'Home',
      href: '/',
      category: 'Home',
      summary: 'Connect with your coaching community. Sign in, apply for membership or see events.',
      keywords: 'homepage start icf nigeria chapter coaching community',
    },
    {
      title: home.welcomeLabel,
      href: `/#${introduction.id}`,
      category: 'Home',
      summary: home.welcomeLead,
      text: [home.welcomeHeading, home.welcomeLead, ...textsOf(home.welcomeText)],
      keywords: 'about icf nigeria',
    },
    {
      title: impact.label,
      href: `/#${impact.id}`,
      category: 'Home',
      summary: textsOf(home.impactText)[0] ?? home.impactLead,
      text: [
        home.impactHeading,
        home.impactLead,
        ...textsOf(home.impactText),
        ...[home.area1Name, home.area1Words],
        ...[home.area2Name, home.area2Words],
        ...[home.area3Name, home.area3Words],
      ],
      keywords: 'what is coaching benefits',
    },
    {
      title: 'How to join',
      href: howToJoin,
      category: 'Membership',
      summary: steps.map(([title, text]) => `${title}: ${text}`).join(' '),
      keywords: 'how to become a member steps',
    },
    {
      title: 'Apply for Membership',
      href: joinLink(settings) ?? '/join',
      category: 'Membership',
      summary: applying
        ? 'Start with your name and email. You then fill in a form, and can stop and come back.'
        : 'Applications are not open here yet.',
      keywords: 'become a member',
    },
    {
      title: 'Activate your account',
      href: '/activate',
      category: 'Membership',
      summary: 'For members of ICF Nigeria who have not used the portal yet.',
      keywords: 'existing member',
    },
    {
      title: 'Sign In',
      href: '/sign-in',
      category: 'Account',
      summary: 'For members, applicants and the team of ICF Nigeria.',
      keywords: 'login portal account',
    },
    {
      title: 'Choose a new password',
      href: '/forgot-password',
      category: 'Account',
      summary: 'If you have forgotten your password, get a link by email.',
      keywords: 'forgot forgotten reset',
    },
    // Only our own list. Events that ICF Nigeria keeps elsewhere are not searched.
    ...(settings.EVENTS_URL
      ? []
      : [
          {
            title: 'Events',
            href: '/events',
            category: 'Events',
            summary:
              settings.EVENTS_MODE === 'open'
                ? 'Public events of ICF Nigeria, and how to get a place.'
                : 'Events are not open here yet.',
          },
        ]),
    {
      title: 'About ICF Nigeria',
      href: '/about',
      category: 'About us',
      summary: words.about.whoLead,
      keywords: 'about us chapter history mission vision ethics icf global',
      text: [
        ...textsOf(words.about.whoText),
        ...[about.statements[0][0], words.about.vision],
        ...[about.statements[1][0], words.about.mission],
        ...textsOf(words.about.purposeText),
        ...[words.about.offer1Name, words.about.offer1Words],
        ...[words.about.offer2Name, words.about.offer2Words],
        ...[words.about.offer3Name, words.about.offer3Words],
        ...[words.about.offer4Name, words.about.offer4Words],
        ...[words.about.offer5Name, words.about.offer5Words],
        ...textsOf(words.about.globalText),
        ...textsOf(words.about.ethicsText),
        ...about.ethics.values,
        ...textsOf(words.about.valueText),
      ],
    },
    {
      title: 'Leadership',
      href: '/leadership',
      category: 'About us',
      summary: 'The officers, directors and trustees who lead ICF Nigeria.',
      keywords: 'board president secretary',
      text: [
        words.leadership.introduction,
        words.leadership.closing,
        ...leaders.flatMap(({ heading, people }) => [
          heading,
          ...people.map(({ name, office }) => `${name}, ${office}`),
        ]),
      ],
    },
    {
      title: 'Membership Directory',
      href: '/membership-directory',
      category: 'Membership',
      summary: 'Where members find each other. It is open to current members, after they sign in.',
      keywords: 'find a coach members',
      text: [
        directory.heading,
        directory.lead,
        ...textsOf(directory.text),
        ...[directory.shownHeading, ...textsOf(directory.shownText)],
        ...[directory.joinHeading, ...textsOf(directory.joinText)],
        ...[directory.coachHeading, ...textsOf(directory.coachText)],
      ],
    },
    ...(articles.length
      ? [
          {
            title: 'News & Articles',
            href: newsPath,
            category: 'News',
            summary: 'News of ICF Nigeria, and articles by its members.',
            keywords: 'announcements blog',
          },
        ]
      : [inPreparation('News & Articles', newsPath, 'News', 'announcements')]),
    {
      title: coachingWeek.heading,
      href: '/international-coaching-week',
      category: 'Events',
      summary: words.coachingWeek.text,
      keywords: 'icw conference',
      text: [
        words.coachingWeek.conferenceName,
        words.coachingWeek.conferencePlace,
        ...textsOf(words.coachingWeek.news),
      ],
    },
    ...articles.map((article): Entry => ({
      title: article.title,
      href: articlePath(article),
      category: 'News',
      summary: article.excerpt,
      text: wordsOf(article),
      keywords: article.author,
      note: article.approval ? undefined : 'Draft',
    })),
    ...(partners.length
      ? [
          {
            title: 'Our Partners',
            href: '/#our-partners',
            category: 'Home',
            summary: `Partners of ICF Nigeria: ${partners.map(({ name }) => name).join(', ')}.`,
            keywords: 'sponsors',
            text: partners.map(({ name }) => name),
          },
        ]
      : []),
    {
      title: 'Gallery',
      href: galleryPath,
      category: 'Gallery',
      summary: 'Photographs of the events of ICF Nigeria.',
      keywords: 'photos pictures albums',
    },
    ...albums.map((album): Entry => ({
      title: album.title,
      href: albumPath(album),
      category: 'Gallery',
      summary: album.summary,
      keywords: `photos pictures album ${album.year} ${album.place}`,
    })),
    {
      title: 'Shop',
      href: shopPath,
      category: 'Shop',
      summary: 'Impact Magazine and books on coaching. Online payment is not open yet.',
      keywords: 'books magazines buy publications',
      text: [words.shop.introduction],
    },
    ...products.map((product): Entry => ({
      title: product.title,
      href: productPath(product),
      category: 'Shop',
      summary: product.summary,
      text: textsOf(product.text),
      keywords: product.category,
    })),
    {
      title: 'FAQs',
      href: '/faqs',
      category: 'FAQs',
      summary: 'Answers about coaching, ICF Nigeria, membership, events and the portal.',
      keywords: 'frequently asked questions',
      text: [faqs.moreHeading, ...textsOf(faqs.moreText)],
    },
    ...topicsOf(lists.questions).flatMap(({ id, title, questions }) =>
      questions.map(({ question, words: said }): Entry => ({
        title: question,
        href: `/faqs#${id}`,
        category: 'FAQs',
        summary: said[0] ?? question,
        text: said,
        keywords: title,
      })),
    ),
    {
      title: 'Contact Us',
      href: '/contact',
      category: 'Contact',
      summary: `Write to ${email}, or find our office in Ikoyi, Lagos.`,
      keywords: 'email address phone social enquiry map',
      text: [...office.lines, contact.moreHeading, ...textsOf(contact.moreText)],
    },
    {
      title: 'Support',
      href: '/support',
      category: 'Support',
      summary: 'Answers to common questions, and how to ask for help with the portal.',
      keywords: 'contact problem',
    },
    ...topics.flatMap((topic) =>
      topic.answers.map(({ question, answer }): Entry => ({
        title: question,
        href: `/support#${topic.id}`,
        category: 'Support',
        summary: answer[0]!,
        text: answer,
        keywords: topic.title,
      })),
    ),
    ...legal(
      'Terms & Conditions',
      '/terms-and-conditions',
      'The rules for using the portal and for membership.',
      'terms and conditions rules legal',
      terms,
      approvals.terms,
      settings,
    ),
    ...legal(
      'Privacy',
      '/privacy',
      'How the portal uses personal data, and what you can ask for.',
      'privacy policy personal data protection ndpa gdpr legal',
      privacy,
      approvals.privacy,
      settings,
    ),
  ];
}
