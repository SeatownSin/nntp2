# Choosing an image that cannot be read does nothing

Level: medium
Confirmed: no

## Where

`app/web/Images.tsx`, line 24 at 599642f.

## What happens

The promise of `choose(file)` has no `catch`. The page does not change and
says nothing.

## How to see it

1. Choose an image file whose mode is 000.

## What should happen

The page says that the file could not be read.
