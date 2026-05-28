# Use Node.js as the base image
FROM node:18-slim

# Set working directory
WORKDIR /usr/src/app

# Copy the entire project (including frontend files)
COPY . .

# Change to server directory and install dependencies
WORKDIR /usr/src/app/server
RUN npm install

# Expose the port the app runs on
EXPOSE 8080

# Start the server
CMD ["npm", "start"]
