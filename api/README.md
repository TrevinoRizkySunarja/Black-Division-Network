# Black Division API (Laravel)

Owns the data, auth, roles, approvals and the public chat/contact endpoints. Setup and context: see the [root README](../README.md) and [docs/api-contract.md](../docs/api-contract.md).

```bash
composer install && cp .env.example .env && php artisan key:generate
php artisan migrate --seed && php artisan serve
./vendor/bin/pest
```
