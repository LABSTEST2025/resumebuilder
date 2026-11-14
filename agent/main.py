"""Entry point of the agent process, launched by `npm run dev:agent`."""

import os
from pathlib import Path

from resume_agent.config import Settings, apply_privacy_defaults, startup_messages

apply_privacy_defaults(os.environ)

import logging

import uvicorn
from dotenv import load_dotenv

from resume_agent.api.app import create_app

load_dotenv(Path(__file__).resolve().parent.parent / ".env", override=False)

settings = Settings.from_env(os.environ)

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
for level, message in startup_messages(settings):
    logging.log(level, message)

uvicorn.run(create_app(settings), host="127.0.0.1", port=settings.agent_port)
