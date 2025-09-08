import {S3Client, ListObjectsV2Command, GetObjectCommand } from '@aws-sdk/client-s3';
import {getSignedUrl} from '@aws-sdk/s3-request-presigner';
import {DynamoDBClient, ScanCommand} from "@aws-sdk/client-dynamodb";

const client = new S3Client({});
const bucket = process.env.BUCKET_NAME;

const ddbclient = new DynamoDBClient({});
const records = process.env.TABLE_NAME;

export async function lambdaHandler(event) {
  const headers = {
    "Access-Control-Allow-Origin": "http://localhost:5173",
    "Access-Control-Allow-Headers": "*",
    "Access-Control-Allow-Methods": "GET,OPTIONS"
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers };
  }

  try {
    const dot = event.queryStringParameters?.dot;

    let params = { TableName: process.env.TABLE_NAME };

    //If a specific dot is requested, filter the results
    if (dot && dot !== "All") {
      params.FilterExpression = "#d = :dotValue";
      params.ExpressionAttributeNames = { "#d": "Dot" };
      params.ExpressionAttributeValues = { ":dotValue": { S: dot } };
    }

    // Collects filtered items and maps to string for easier handling
    const data = await ddbclient.send(new ScanCommand(params));
    const items = data.Items || [];

    const photos = await Promise.all(
      items.map(async (item) => {
        const s3Key = item.S3Key.S;

        // Generate a signed URL for the file
        const url = await getSignedUrl(
          client,
          new GetObjectCommand({ Bucket: bucket, Key: s3Key }),
          { expiresIn: 3600 }
        );

        return {
          photoID: item.photoID.S,
          filename: item.filename.S,
          dot: item.dot.S,
          timestamp: item.timestamp.S,
          s3Key,
          url,
        };
      })
    );
    

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ photos }),
    };
  } catch (err) {
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({ error: err.message }),
      };
    }
}



//     const listCommand = new ListObjectsV2Command({
//       Bucket: bucket,
//       Prefix: prefix,
//     });

//     const response = await client.send(listCommand);

//     const files = await Promise.all(
//       (response.Contents || []).map(async (item) => {
//         const url = await getSignedUrl(
//           client,
//           new GetObjectCommand({ Bucket: bucket, Key: item.Key }),
//           { expiresIn: 3600 }
//         );

//         return {
//           key: item.Key,
//           url,
//           lastModified: item.LastModified,
//           size: item.Size,
//         };
//       })
//     );

//     return {
//       statusCode: 200,
//       headers,
//       body: JSON.stringify({ files }),
//     };
//   } catch (err) {
//     return {
//       statusCode: 500,
//       headers,
//       body: JSON.stringify({ error: err.message }),
//     };
//   }
// }