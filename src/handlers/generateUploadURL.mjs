import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { DynamoDBClient, PutItemCommand } from "@aws-sdk/client-dynamodb";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import crypto from "crypto";
//import { v4 as uuidv4 } from "uuid";

const client = new S3Client({});
const bucket = process.env.BUCKET_NAME;
const ddbclient = new DynamoDBClient({});
//const records = process.env.TABLE_NAME;

export async function lambdaHandler(event) {
  const headers = {
    "Access-Control-Allow-Origin": "http://localhost:5173",
    "Access-Control-Allow-Headers": "*",
    "Access-Control-Allow-Methods": "OPTIONS,POST,PUT"
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: JSON.stringify({message: "CORS preflight success"}) };
  }

  try {
    const { filename, contentType, folder} = JSON.parse(event.body);

    // Generate a unique ID for the record and the S3 object key
    const photoID = crypto.randomUUID();
    const key = `${folder}/${photoID}-${filename}`;


    // Generate a presigned URL for uploading the file to S3
    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
    });

    const uploadURL = await getSignedUrl(client, command, { expiresIn: 60 });

    // Store metadata in DynamoDB
    const timestamp = new Date().toISOString();
    await ddbclient.send(new PutItemCommand({
      TableName: process.env.TABLE_NAME,
      Item: {
        photoID: { S: photoID },
        filename: { S: filename },
        s3Key: { S: key },
        dot: { S: folder || "None" },
        timestamp: { S: timestamp },
      },
    }));

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ uploadURL, photoID, s3Key: key }),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: err.message })
    };
  }
}
