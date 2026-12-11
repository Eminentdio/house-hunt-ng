.PHONY: up db backend frontend migrate seed test

up:
	docker compose up --build

db:
	docker compose up -d db

migrate:
	cd backend && .venv/bin/python manage.py migrate

seed:
	cd backend && .venv/bin/python manage.py seed

backend:
	cd backend && .venv/bin/python manage.py runserver

frontend:
	cd frontend && npm run dev

test:
	cd backend && .venv/bin/python manage.py test
