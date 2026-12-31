FROM php:8.4-cli

RUN apt-get update && apt-get install -y --no-install-recommends \
    git unzip libpq-dev libzip-dev postgresql-client \
    && docker-php-ext-install pdo_pgsql \
    && rm -rf /var/lib/apt/lists/*

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
WORKDIR /var/www/html
COPY uploads.ini $PHP_INI_DIR/conf.d/uploads.ini
COPY . .

RUN cp .env.example .env \
    && composer install --no-interaction --prefer-dist --optimize-autoloader \
    && chown -R www-data:www-data storage bootstrap/cache

EXPOSE 8000
CMD ["sh", "-c", "php artisan config:clear --ansi && if [ -z \"$APP_KEY\" ]; then php artisan key:generate --force; fi && php artisan serve --host=0.0.0.0 --port=8000"]
