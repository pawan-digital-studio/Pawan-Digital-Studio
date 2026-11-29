import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { contactDetails } from '../data/contact.js'
import { getSocialLink } from '../data/socialLinks.js'
import { Reveal } from './Reveal.jsx'

const whatsappUrl = getSocialLink('whatsapp')?.url

const questions = [
  {
    question: 'What services does Pawan Digital Studio provide?',
    answer:
      'Services include business website development, e-commerce and product catalogues, portfolio and personal websites, and website redesign and maintenance.',
  },
  {
    question: 'How much does a website cost?',
    answer:
      'Cost depends on the project scope, features, content, and other requirements. Share your brief and budget through the enquiry form to discuss a suitable scope; there are no fixed prices listed here.',
  },
  {
    question: 'How long does it take to build a website?',
    answer:
      'The timeline depends on the size of the site, its features, content readiness, and review needs. A realistic schedule can be discussed once the project requirements are clear.',
  },
  {
    question: 'Will my website work on mobile devices?',
    answer:
      'Yes. Websites are designed with responsive layouts intended to work across mobile phones, tablets, and desktop screens.',
  },
  {
    question: 'Can I request changes after delivery?',
    answer:
      'Post-delivery changes can be discussed as follow-up work. Any included revisions or ongoing updates depend on the scope agreed for your project.',
  },
  {
    question: 'Do you provide website maintenance?',
    answer:
      'Website maintenance is available, including support for updates and fixes. The right maintenance scope can be discussed based on your website and needs.',
  },
  {
    question: 'Will I get my own domain?',
    answer:
      'Your website can use a domain you already own or a new domain you register. Domain registration, renewal, and account arrangements should be confirmed as part of project planning.',
  },
  {
    question: 'How can I contact Pawan Digital Studio?',
    answer: (
      <>
        Send a project enquiry through the <a href="#contact">contact form</a>,
        email <a href={`mailto:${contactDetails.email}`}>{contactDetails.email}</a>
        {whatsappUrl && (
          <>
            , or start a conversation on{' '}
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
              WhatsApp
            </a>
          </>
        )}
        .
      </>
    ),
  },
]

function FAQItem({ question, answer, index, openIndex, setOpenIndex }) {
  const reduceMotion = useReducedMotion()
  const isOpen = openIndex === index
  const buttonId = `faq-question-${index + 1}`
  const answerId = `faq-answer-${index + 1}`

  return (
    <article className={`faq-item${isOpen ? ' is-open' : ''}`}>
      <h3>
        <button
          className="faq-question"
          id={buttonId}
          type="button"
          aria-expanded={isOpen}
          aria-controls={isOpen ? answerId : undefined}
          onClick={() => setOpenIndex(isOpen ? null : index)}
        >
          <span className="faq-question-number">0{index + 1}</span>
          <span>{question}</span>
          <ChevronDown size={18} aria-hidden="true" />
        </button>
      </h3>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            className="faq-answer"
            id={answerId}
            role="region"
            aria-labelledby={buttonId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{
              duration: reduceMotion ? 0 : 0.24,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            <p>{answer}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </article>
  )
}

export function FAQ() {
  const [openIndex, setOpenIndex] = useState(null)

  return (
    <section className="faq-section section-pad" id="faq">
      <div className="shell faq-layout">
        <Reveal className="faq-intro">
          <p className="eyebrow">Frequently asked questions</p>
          <h2>A few things<br />you might <span>wonder.</span></h2>
          <p>
            Helpful answers about the process, project scope, and getting
            started with Pawan Digital Studio.
          </p>
          <a className="faq-contact-link" href="#contact">
            Have another question? Get in touch
            <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </Reveal>
        <div className="faq-list">
          {questions.map(({ question, answer }, index) => (
            <Reveal
              className="faq-item-reveal"
              delay={index * 0.035}
              key={question}
            >
              <FAQItem
                question={question}
                answer={answer}
                index={index}
                openIndex={openIndex}
                setOpenIndex={setOpenIndex}
              />
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
