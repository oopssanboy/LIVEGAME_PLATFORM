
FROM php:8.4-cli AS base

RUN apt-get update && apt-get install -y \
    git \
    unzip \
    libpq-dev \
    libzip-dev \
    libicu-dev \
    libonig-dev \
    libxml2-dev \
    libcurl4-openssl-dev \
    $PHPIZE_DEPS \
    && docker-php-ext-install -j"$(nproc)" \
        pdo \
        pdo_pgsql \
        zip \
        intl \
        bcmath \
        mbstring \
        xml \
        curl \
        pcntl \
        sockets \
    && pecl install redis \
    && docker-php-ext-enable redis \
    && rm -rf /var/lib/apt/lists/*

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /var/www/html

COPY composer.json composer.lock ./

RUN composer install \
    --no-interaction \
    --no-scripts \
    --no-autoloader

COPY . .

# Tạo các thư mục Laravel cần thiết
RUN mkdir -p \
    bootstrap/cache \
    storage/framework/cache/data \
    storage/framework/sessions \
    storage/framework/views \
    storage/logs \
    storage/app/private

# Cấp quyền ghi cho các thư mục runtime
RUN chmod -R 775 bootstrap/cache storage

# Generate optimized autoload
# Dùng log broadcaster trong quá trình build image.
# Reverb chỉ được kích hoạt khi container chạy.
RUN BROADCAST_CONNECTION=log composer dump-autoload --optimize

EXPOSE 8000

CMD ["php", "artisan", "serve", "--host=0.0.0.0", "--port=8000"]