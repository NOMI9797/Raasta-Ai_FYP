"use client";

import { useRef, useState } from "react";

const faqList = [
  {
    question: "What does Raasta-AI do?",
    answer: (
      <p>
        Two things. For hiring, it writes and publishes job posts, collects applications, screens every resume, interviews
        shortlisted candidates with the Raasta AI Interviewer and prepares a final shortlist. For client acquisition, it finds
        people and companies that match your ideal customer, researches them and writes the first message.
      </p>
    ),
  },
  {
    question: "Does the AI reject candidates on its own?",
    answer: (
      <p>
        No. Raasta-AI suggests a decision with its reasons, and a person confirms every rejection. You can allow automatic final
        decisions for a job if you choose to, but it is off by default.
      </p>
    ),
  },
  {
    question: "What does the candidate need for the AI interview?",
    answer: (
      <p>
        Only a browser with a microphone and a camera. They open the link from their invitation, check their devices and talk to
        the Raasta AI Interviewer. Nothing to install.
      </p>
    ),
  },
  {
    question: "Which platforms does it work with?",
    answer: (
      <p>
        Jobs can be posted to LinkedIn, Rozee.pk and Indeed, and every job has its own public apply page. Sales campaigns find
        leads on LinkedIn and companies that are hiring on job boards.
      </p>
    ),
  },
  {
    question: "What is the agent?",
    answer: (
      <div className="space-y-2 leading-relaxed">
        <p>
          The agent works through a job&apos;s or a campaign&apos;s steps for you. In <strong>Semi-auto</strong> it prepares
          everything and asks you before publishing, shortlisting or contacting anyone. In <strong>Auto</strong> it goes ahead on
          its own, but rejections and final decisions still come to you.
        </p>
      </div>
    ),
  },
  {
    question: "Can I use only hiring, or only sales?",
    answer: (
      <p>
        Yes. When you sign up you choose hiring, sales or both, and you only see what you chose. You can change it later in
        Settings.
      </p>
    ),
  },
];

const Item = ({ item }) => {
  const accordion = useRef(null);
  const [isOpen, setIsOpen] = useState(false);

  return (
    <li>
      <button
        className="relative flex gap-2 items-center w-full py-5 text-base font-semibold text-left border-t md:text-lg border-base-content/10"
        onClick={(e) => {
          e.preventDefault();
          setIsOpen(!isOpen);
        }}
        aria-expanded={isOpen}
      >
        <span className={`flex-1 text-base-content ${isOpen ? "text-primary" : ""}`}>
          {item?.question}
        </span>
        <svg
          className="flex-shrink-0 w-4 h-4 ml-auto fill-current"
          viewBox="0 0 16 16"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect y="7" width="16" height="2" rx="1"
            className={`transform origin-center transition duration-200 ease-out ${isOpen && "rotate-180"}`}
          />
          <rect y="7" width="16" height="2" rx="1"
            className={`transform origin-center rotate-90 transition duration-200 ease-out ${isOpen && "rotate-180 hidden"}`}
          />
        </svg>
      </button>

      <div
        ref={accordion}
        className="transition-all duration-300 ease-in-out opacity-80 overflow-hidden"
        style={
          isOpen
            ? { maxHeight: accordion?.current?.scrollHeight, opacity: 1 }
            : { maxHeight: 0, opacity: 0 }
        }
      >
        <div className="pb-5 leading-relaxed text-base-content/70">{item?.answer}</div>
      </div>
    </li>
  );
};

const FAQ = () => {
  return (
    <section className="border-t border-base-300" id="faq">
      <div className="py-24 px-8 max-w-7xl mx-auto flex flex-col md:flex-row gap-12">
        <div className="flex flex-col text-left basis-1/2">
          <p className="inline-block font-semibold text-primary mb-4">FAQ</p>
          <p className="sm:text-4xl text-3xl font-extrabold text-base-content">
            Questions and answers
          </p>
          <p className="mt-4 text-base-content/60 leading-relaxed">
            The short answers to what people ask first.
          </p>
        </div>

        <ul className="basis-1/2">
          {faqList.map((item, i) => (
            <Item key={i} item={item} />
          ))}
        </ul>
      </div>
    </section>
  );
};

export default FAQ;
