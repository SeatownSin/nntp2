# Image sizes

Give each image in a post its width and height, so that the feed does not
jump as images arrive. The page cannot know the size before it has the image,
so the server has to read it from the file and send it with the item.

## Open questions

1. Where the size is read: from the first bytes of each file when the feed is
   read, or once, when the image is added or fetched?
2. Whether the size belongs in the format, in the header that names the file,
   and what to do when it does not match the image.
