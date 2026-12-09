# SIFT

**An autonomous AI research desk built to separate market signals from noise.**

SIFT is a multi-agent AI research system designed to analyse Indian equity markets, challenge competing market perspectives, verify evidence, and generate probability-based forecasts with risk-managed paper portfolios.

Rather than relying on a single AI response, SIFT uses specialised agents to research, debate, verify, and evaluate market information before producing a final assessment.

## What it does

- **Research:** Analyses the provided market dataset, including filings, prices, news, and sentiment.
- **Debate:** Uses multiple agents with different market perspectives to challenge conclusions.
- **Forecast:** Generates directional predictions with explicit probabilities and time horizons.
- **Verify:** Connects research claims to their supporting documents and passages.
- **Detect:** Flags suspicious rumours, misleading information, and prompt injection attempts.
- **Manage Risk:** Constructs paper portfolios within defined position and drawdown limits.
- **Explain:** Converts research findings into clear explanations for everyday investors.

## Workflow

```text
Market Dataset
      |
      v
Research Agent
      |
      v
Bullish / Bearish / Neutral Agents
      |
      v
Agent Debate
      |
      v
Verification Agent
      |
      v
Judge Agent
      |
      v
Probability Forecast
      |
      v
Risk Manager
      |
      v
Paper Portfolio
      |
      v
Research Dashboard
```

## Tech Stack

- Frontend: [Your framework]
- Backend: [Your framework]
- AI Models: [Your model/provider]
- Data Processing: [Your libraries]
- Database: [Your database]
- Deployment: [Your platform]

## Project Structure

```text
SIFT/
├── frontend/
├── backend/
├── agents/
│   ├── research_agent.py
│   ├── bullish_agent.py
│   ├── bearish_agent.py
│   ├── verification_agent.py
│   └── judge_agent.py
├── core/
│   ├── forecasting.py
│   ├── risk_manager.py
│   └── citation_engine.py
├── data/
├── outputs/
│   ├── forecasts.json
│   └── portfolio.json
├── demo/
├── tests/
├── requirements.txt
├── .env.example
└── README.md
```

## Responsible Use

SIFT is designed for financial research and educational purposes.

- Paper trading only.
- No real-money transactions.
- No live brokerage integrations.
- No guaranteed returns.
- Forecasts are probabilistic and subject to uncertainty.
- Market facts are based exclusively on the provided hackathon dataset.

## Development Disclosure

AI coding assistants were used during development for coding assistance and debugging. Models, providers, and tools used are documented here: [Add actual tools and models used].
