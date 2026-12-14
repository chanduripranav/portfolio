/*
 * Scripted answers used when Gemini is unavailable. These are not AI replies,
 * and the chat always labels them. Keep the facts in step with
 * backend/src/portfolio-context.js.
 */
(function () {
  "use strict";

  const EMAIL = "pranavachanduri@gmail.com";

  const ANSWERS = {
    about:
      "Pranava Preethivardhan Chanduri is a software engineer and applied AI researcher pursuing an MS in Data Science at the University of North Texas (GPA 3.88/4.0, expected May 2027). His experience covers full-stack development, backend systems, applied AI research, machine learning and data engineering.",
    experience:
      "Pranava's experience:\n- **Graduate Research Assistant, University of North Texas** (Aug 2026 – Present): healthcare data pipelines, biomedical NLP and multimodal AI evaluation.\n- **Graduate Research Assistant, Data Visualization & Extreme Reality Lab, UNT** (Sep 2025 – Mar 2026): VR/MR systems for cyber situational awareness.\n- **Software Development Engineer, MSRcosmos** (Jun 2023 – Sep 2024): reduced database latency by 25%, delivered a React Native and Node.js e-commerce app, and added automated testing to CI/CD pipelines.",
    research:
      "Results to date:\n- **OncoRE-Bench:** cancer-specific relation extraction with a 76.4% relative gain in typed-positive F1 (0.3722 to 0.6567).\n- **Global Cancer Epidemiology:** a 27-script Python pipeline covering 186 countries and 36 cancer types.\n\nOngoing research:\n- **Dream, Then Verify:** reliability of synthetic video.\n- **Does Consent Survive the Dream?:** federated machine unlearning and consent revocation.",
    careconnect:
      "**CareConnect AI** is a healthcare AI project from the Perficient Industry Cohort (a project, not employment). It gives plain-language, source-cited pricing answers for three imaging procedures. Prices come only from parameterized SQL, never from the AI, and a rules-based fallback covers AI outages. It was validated across eight automated acceptance scenarios.\n\nBuilt with Python, Claude API, Streamlit, SQLite, Pydantic and pytest.",
    meetmind:
      "**MeetMind AI** is an agentic meeting assistant that extracts action items and drafts follow-ups. It integrates Google Calendar and email, keeps context with FAISS and Neo4j, and asks for approval through Accept, Edit and Dismiss. Code: https://github.com/chanduripranav/meetmind-ai",
    satellite:
      "**Satellite Image Land Classification** uses PyTorch and U-Net++, trained and evaluated on 803 satellite images. It reached about 0.81 mean IoU and 90–96% accuracy across main land classes, with a Flask app for reviewing per-class performance. Code: https://github.com/chanduripranav/Satellite-Image-Land-Classification-",
    projects:
      "Featured projects:\n- **CareConnect AI:** source-cited healthcare pricing answers (Perficient Industry Cohort Project).\n- **MeetMind AI:** agentic meeting assistant.\n- **Satellite Image Land Classification:** U-Net++ segmentation.\n- **Agentic RAG System:** hybrid retrieval with citation validation.\n- **Demand Forecasting ML Pipeline:** 28-day retail forecasts with XGBoost.",
    skills:
      "- **Programming:** Python, Java, SQL, C++, C#, JavaScript, TypeScript, Bash\n- **Generative AI:** LLMs, AI agents, RAG, MCP, LangChain, LLM evaluation\n- **Machine Learning:** PyTorch, TensorFlow, scikit-learn, NLP, computer vision\n- **Backend and Web:** REST APIs, FastAPI, Node.js, Spring, React\n- **Cloud and DevOps:** AWS, Azure, Google Cloud, Docker, Kubernetes, Terraform\n- **Data:** PostgreSQL, DynamoDB, Spark, Snowflake, Databricks, Power BI, Tableau",
    publications:
      "- **Award:** Third Place, SSAI AI Expo 2026, for OncoRE-Bench.\n- **Accepted:** How Much Cancer Is in BioRED? Chemical–Disease Relation Extraction. IEEE BIBM workshop, first author.\n- **Published:** Comparative Analysis of Handwritten Digit Recognition Using MLP, CNN, and LeNet-5 Models. IEEE Xplore, 2025. Best Paper Award.\n- **Published:** A Study on Blockchain Technology: Architecture, Consensus and Applications. Springer LNNS, 2025.",
    education:
      "- **MS, Data Science:** University of North Texas, GPA 3.88/4.0, expected May 2027.\n- **B.Tech, Computer Science & Engineering (AI & ML):** SRM University, India, May 2025.",
    availability: `Pranava is open to internships, and to full-time opportunities starting May 2027. The best way to discuss timing is by email: ${EMAIL}`,
    fit:
      "Reasons to consider Pranava for a software engineering role:\n- **Industry experience:** as a Software Development Engineer at MSRcosmos, he reduced database latency by 25% and delivered a full-stack e-commerce app.\n- **Reliability focus:** automated testing in CI/CD pipelines, and eight acceptance scenarios for CareConnect AI.\n- **Data and AI depth:** a 27-script ETL pipeline covering 186 countries, plus a first-author IEEE BIBM workshop paper acceptance.",
    contact: `You can reach Pranava here:\n- **Email:** ${EMAIL}\n- **LinkedIn:** https://www.linkedin.com/in/pranava-preethivardhan-chanduri-0a8941253/\n- **GitHub:** https://github.com/chanduripranav\n- **Phone:** [+1 (940) 304-6977](tel:+19403046977)`,
    unknown: `I don't have that information. Please ask Pranava directly at ${EMAIL}`,
    greeting: "Hello! Ask about Pranava's experience, research, projects, skills or availability.",
    thanks: "You're welcome! Is there anything else you'd like to know about Pranava?",
    fallback:
      "I can only give scripted answers right now. Try asking about Pranava's experience, research, projects, skills, publications, education, availability or contact details.",
  };

  // The first match wins, so specific topics come before broad ones.
  const RULES = [
    ["unknown", /salar|compensation|\bpay\b|visa|sponsor|immigra|authoriz|citizen|green card|\bopt\b|\bcpt\b|relocat/],
    ["careconnect", /care ?connect|perficient/],
    ["meetmind", /meet ?mind|\bprism\b/],
    ["satellite", /satellite|land (cover|class)|u-?net/],
    ["fit", /\bwhy\b|consider|\bhire\b|good fit|suitab|strength|stand out/],
    ["availability", /availab|internships?\b|\bstart\b|full-?time|notice period|when can|\bopen to\b/],
    ["contact", /contact|e-?mail|phone|linkedin|github|reach (him|out)|get in touch/],
    ["publications", /publi|paper|award|ieee|springer|journal/],
    ["research", /research|oncore|cancer|unlearn|consent survive|dream/],
    ["skills", /skill|language|stack|technolog|framework|\btools?\b|python|java|\bsql\b|cloud|docker|react/],
    ["projects", /project|portfolio|\brag\b|forecast|built/],
    ["education", /educat|degree|universit|college|\bgpa\b|graduat|\bunt\b|\bsrm\b|stud(y|ies)/],
    ["experience", /experience|\bwork|\bjobs?\b|career|msrcosmos|employ|background/],
    ["about", /about|who (is|are)|introduc|pranava/],
    ["thanks", /\bthanks?\b|thank you/],
    ["greeting", /^(hi|hello|hey|good (morning|afternoon|evening))\b/],
  ];

  function answer(question) {
    const text = question.toLowerCase();
    const rule = RULES.find(([, pattern]) => pattern.test(text));
    return ANSWERS[rule ? rule[0] : "fallback"];
  }

  window.PORTFOLIO_FALLBACK = {
    answer,
    suggestions: [
      "Tell me about Pranava.",
      "What software engineering experience does he have?",
      "What is his current AI research?",
      "Explain CareConnect AI.",
      "What programming languages does he know?",
      "What publications and awards does he have?",
      "Is he available for internships?",
      "When can he start a full-time position?",
      "Why should we consider him for a software engineering role?",
    ],
  };
})();
